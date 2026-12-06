import SwiftUI

@main
struct DoubleTaskApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @State private var model = AppModel()
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage("appearance") private var appearance = Appearance.system

    init() {
        // Large and inline navigation titles in the brand typeface.
        let navigationBar = UINavigationBar.appearance()
        navigationBar.largeTitleTextAttributes = [.font: BrandFont.uiFont(34, .extraBold, relativeTo: .largeTitle)]
        navigationBar.titleTextAttributes = [.font: BrandFont.uiFont(17, .bold, relativeTo: .headline)]
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .tint(Palette.accent)
                .preferredColorScheme(appearance.colorScheme)
                .task {
                    appDelegate.model = model
                    await model.launch()
                    #if DEBUG
                    // For screenshots: `SIMCTL_CHILD_DOUBLETASK_OPEN=doubletask://plan xcrun simctl launch …`.
                    if let link = ProcessInfo.processInfo.environment["DOUBLETASK_OPEN"], let url = URL(string: link) {
                        model.open(url)
                    }
                    #endif
                }
                .onOpenURL { model.open($0) }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    if let url = activity.webpageURL { model.open(url) }
                }
                .onChange(of: scenePhase) { _, phase in
                    switch phase {
                    case .active: model.sceneBecameActive()
                    case .background: model.sceneEnteredBackground()
                    default: break
                    }
                }
        }
    }
}

enum Appearance: String, CaseIterable, Identifiable {
    case system, light, dark

    var id: Self { self }

    var label: String {
        switch self {
        case .system: "Automatic"
        case .light: "Light"
        case .dark: "Dark"
        }
    }

    var colorScheme: ColorScheme? {
        switch self {
        case .system: nil
        case .light: .light
        case .dark: .dark
        }
    }
}
