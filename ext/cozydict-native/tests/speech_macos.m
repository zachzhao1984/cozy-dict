// Run on macOS with an audio output device:
// clang -fobjc-arc -fblocks -Wno-deprecated-declarations tests/speech_macos.m \
//   -framework Foundation -framework AVFoundation -o /tmp/cozydict-speech-test && /tmp/cozydict-speech-test
#define COZYDICT_SPEECH_TEST_SILENT 1
#import "../src/speech_macos.m"

int main(void) {
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_DEFAULT, 0), ^{
        const char *accents[] = {"en-US", "en-GB"};
        for (int i = 0; i < 2; i++) {
            char *error = cozydict_macos_speak("hello", accents[i]);
            if (error) {
                fprintf(stderr, "%s: %s\n", accents[i], error);
                free(error);
                exit(1);
            }
            printf("%s playback completed\n", accents[i]);
        }
        exit(0);
    });
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 30 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
        fprintf(stderr, "Speech test timed out\n");
        exit(1);
    });
    dispatch_main();
}
