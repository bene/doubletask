import SwiftUI
import WidgetKit

@main
struct DoubleTaskWidgetBundle: WidgetBundle {
    var body: some Widget {
        TodayWidget()
        HeatmapWidget()
        FocusLiveActivity()
    }
}
