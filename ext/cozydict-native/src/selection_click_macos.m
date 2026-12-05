#import <AppKit/AppKit.h>
#import <CoreGraphics/CoreGraphics.h>

// Both monitors and their state live on AppKit's main thread. They record only
// whether a mouse press landed outside the current panel, never its contents.
static id globalMonitor;
static id localMonitor;
static CGRect panelBounds;
static BOOL outsidePressed;

static void recordPress(NSEvent *event) {
    CGEventRef cgEvent = event.CGEvent;
    if (cgEvent && !CGRectContainsPoint(panelBounds, CGEventGetLocation(cgEvent))) {
        outsidePressed = YES;
    }
}

bool cozy_selection_watch(double x, double y, double width, double height) {
    panelBounds = CGRectMake(x, y, width, height);
    outsidePressed = NO;
    if (globalMonitor && localMonitor) return true;
    NSEventMask mask = NSEventMaskLeftMouseDown | NSEventMaskRightMouseDown | NSEventMaskOtherMouseDown;
    globalMonitor = [NSEvent addGlobalMonitorForEventsMatchingMask:mask handler:^(NSEvent *event) {
        recordPress(event);
    }];
    localMonitor = [NSEvent addLocalMonitorForEventsMatchingMask:mask handler:^NSEvent *(NSEvent *event) {
        recordPress(event);
        return event;
    }];
    if (!globalMonitor || !localMonitor) {
        if (globalMonitor) [NSEvent removeMonitor:globalMonitor];
        if (localMonitor) [NSEvent removeMonitor:localMonitor];
        globalMonitor = nil;
        localMonitor = nil;
        return false;
    }
    return true;
}

bool cozy_selection_take_outside_press(void) {
    BOOL result = outsidePressed;
    outsidePressed = NO;
    return result;
}

void cozy_selection_stop_watch(void) {
    if (globalMonitor) [NSEvent removeMonitor:globalMonitor];
    if (localMonitor) [NSEvent removeMonitor:localMonitor];
    globalMonitor = nil;
    localMonitor = nil;
    outsidePressed = NO;
}
