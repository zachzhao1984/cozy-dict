#import <AVFoundation/AVFoundation.h>
#import <Foundation/Foundation.h>
#import <dispatch/dispatch.h>
#import <stdlib.h>
#import <string.h>

// All synthesizer and audio-engine operations run on the main queue. The Rust
// caller serializes requests and waits on a worker thread, never the main thread.
static AVSpeechSynthesizer *synthesizer;

@interface CozySpeechJob : NSObject
@property(nonatomic, strong) AVAudioEngine *engine;
@property(nonatomic, strong) AVAudioPlayerNode *player;
@property(nonatomic, strong) dispatch_semaphore_t done;
@property(nonatomic, copy) NSString *error;
@property(nonatomic) NSUInteger pending;
@property(nonatomic) BOOL ended;
@property(nonatomic) BOOL received;
@property(nonatomic) BOOL finished;
@end

@implementation CozySpeechJob
- (void)finish:(NSString *)error {
    if (self.finished) return;
    self.finished = YES;
    self.error = error;
    if (error) [synthesizer stopSpeakingAtBoundary:AVSpeechBoundaryImmediate];
    [self.player stop];
    [self.engine stop];
    dispatch_semaphore_signal(self.done);
}

- (void)receive:(AVAudioPCMBuffer *)buffer {
    if (self.finished) return;
    if (!buffer) {
        self.ended = YES;
        if (!self.pending) [self finish:self.received ? nil : @"Speech synthesis produced no audio"];
        return;
    }
    self.received = YES;
    if (!self.engine) {
        self.engine = [AVAudioEngine new];
        self.player = [AVAudioPlayerNode new];
        [self.engine attachNode:self.player];
#ifdef COZYDICT_SPEECH_TEST_SILENT
        self.engine.mainMixerNode.outputVolume = 0;
#endif
        [self.engine connect:self.player to:self.engine.mainMixerNode format:buffer.format];
        NSError *error = nil;
        if (![self.engine startAndReturnError:&error]) {
            [self finish:error.localizedDescription ?: @"Could not start audio output"];
            return;
        }
        [self.player play];
    }
    self.pending++;
    [self.player scheduleBuffer:buffer completionCallbackType:AVAudioPlayerNodeCompletionDataPlayedBack completionHandler:^(AVAudioPlayerNodeCompletionCallbackType type) {
        (void)type;
        dispatch_async(dispatch_get_main_queue(), ^{
            if (self.finished) return;
            self.pending--;
            if (self.ended && !self.pending) [self finish:nil];
        });
    }];
}
@end

// AVSpeechSynthesizer may reuse callback memory after the block returns.
static AVAudioPCMBuffer *copy_buffer(AVAudioPCMBuffer *source) {
    AVAudioPCMBuffer *copy = [[AVAudioPCMBuffer alloc] initWithPCMFormat:source.format frameCapacity:source.frameLength];
    if (!copy) return nil;
    copy.frameLength = source.frameLength;
    const AudioBufferList *src = source.audioBufferList;
    AudioBufferList *dst = copy.mutableAudioBufferList;
    if (src->mNumberBuffers != dst->mNumberBuffers) return nil;
    for (UInt32 i = 0; i < src->mNumberBuffers; i++) {
        if (!src->mBuffers[i].mData || !dst->mBuffers[i].mData ||
            src->mBuffers[i].mDataByteSize > dst->mBuffers[i].mDataByteSize) return nil;
        memcpy(dst->mBuffers[i].mData, src->mBuffers[i].mData, src->mBuffers[i].mDataByteSize);
    }
    return copy;
}

// Returns a malloc-owned error string, or NULL on successful playback.
char *cozydict_macos_speak(const char *text, const char *accent) {
    @autoreleasepool {
        NSString *phrase = [NSString stringWithUTF8String:text];
        NSString *language = [NSString stringWithUTF8String:accent];
        if (!phrase || !language) return strdup("Invalid pronunciation text");
        CozySpeechJob *job = [CozySpeechJob new];
        job.done = dispatch_semaphore_create(0);
        dispatch_async(dispatch_get_main_queue(), ^{
            static dispatch_once_t once;
            dispatch_once(&once, ^{ synthesizer = [AVSpeechSynthesizer new]; });
            AVSpeechSynthesisVoice *voice = [AVSpeechSynthesisVoice voiceWithLanguage:language];
            if (!voice || [voice.language caseInsensitiveCompare:language] != NSOrderedSame) {
                [job finish:[NSString stringWithFormat:@"No installed macOS voice for %@", language]];
                return;
            }
            AVSpeechUtterance *utterance = [AVSpeechUtterance speechUtteranceWithString:phrase];
            utterance.voice = voice;
            [synthesizer writeUtterance:utterance toBufferCallback:^(AVAudioBuffer *audio) {
                if (![audio isKindOfClass:[AVAudioPCMBuffer class]]) {
                    dispatch_async(dispatch_get_main_queue(), ^{ [job finish:@"Unsupported speech audio format"]; });
                    return;
                }
                AVAudioPCMBuffer *pcm = (AVAudioPCMBuffer *)audio;
                if (pcm.frameLength == 0) {
                    dispatch_async(dispatch_get_main_queue(), ^{ [job receive:nil]; });
                    return;
                }
                AVAudioPCMBuffer *copy = copy_buffer(pcm);
                dispatch_async(dispatch_get_main_queue(), ^{
                    if (copy) [job receive:copy];
                    else [job finish:@"Could not copy speech audio"];
                });
            }];
        });
        // Allow longer input to finish without leaving a failed request blocked forever.
        int64_t timeout = (60 + (int64_t)phrase.length / 8) * NSEC_PER_SEC;
        if (dispatch_semaphore_wait(job.done, dispatch_time(DISPATCH_TIME_NOW, timeout))) {
            dispatch_async(dispatch_get_main_queue(), ^{ [job finish:@"Speech playback timed out"]; });
            return strdup("Speech playback timed out");
        }
        return job.error ? strdup(job.error.UTF8String ?: "System speech failed") : NULL;
    }
}
