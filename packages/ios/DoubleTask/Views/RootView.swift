import SwiftUI

struct RootView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        @Bindable var model = model
        ZStack {
            Palette.background.ignoresSafeArea()
            switch model.phase {
            case .launching:
                LaunchView()
            case .signedOut:
                WelcomeFlow()
                    .transition(.opacity)
            case .onboarding:
                OnboardingView()
                    .transition(.move(edge: .trailing).combined(with: .opacity))
            case .ready:
                MainTabView()
                    .transition(.opacity)
            }
        }
        .overlay { ConfettiView(trigger: model.confetti).ignoresSafeArea().allowsHitTesting(false) }
        .overlay { ToastOverlay(center: model.toasts) }
        // Signed out, the welcome flow takes the invite into sign-up instead.
        .sheet(item: Binding(
            get: { model.phase == .ready || model.phase == .onboarding ? model.pendingInvite.map(InviteCode.init) : nil },
            set: { model.pendingInvite = $0?.code }
        )) { invite in
            JoinInviteSheet(code: invite.code)
        }
    }
}

private struct InviteCode: Identifiable {
    let code: String
    var id: String { code }
}

/// Shown for the moment it takes to read the session from the keychain.
private struct LaunchView: View {
    var body: some View {
        LogoMark()
            .frame(width: 72, height: 72)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

struct MainTabView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        @Bindable var model = model
        TabView(selection: $model.tab) {
            Tab("Today", systemImage: "sun.max.fill", value: AppTab.today) {
                TodayView()
            }
            Tab("Plan", systemImage: "calendar.badge.clock", value: AppTab.plan) {
                PlanView()
            }
            .badge(planNeedsAttention ? Text("!") : nil)
            Tab("Focus", systemImage: "timer", value: AppTab.focus) {
                FocusView()
            }
            Tab("Progress", systemImage: "flame.fill", value: AppTab.progress) {
                ProgressScreen()
            }
            Tab("Settings", systemImage: "gearshape.fill", value: AppTab.settings) {
                SettingsView()
            }
        }
        .tint(Palette.accent)
        .tabBarMinimizeBehavior(.onScrollDown)
        .sheet(isPresented: $model.showsActivity, onDismiss: model.markActivityRead) {
            ActivitySheet()
        }
        .onChange(of: model.tab) { _, tab in
            Haptics.tap()
            if tab == .progress {
                Task {
                    await model.loadHistory(.me)
                    await model.loadHistory(.buddy)
                }
            }
        }
    }

    /// Tomorrow is still empty and the deadline is close: worth a badge on the Plan tab.
    private var planNeedsAttention: Bool {
        guard let tomorrow = model.overview?.me.tomorrow else { return false }
        return tomorrow.editable && tomorrow.tasks.isEmpty && tomorrow.lockAt - Date.now.ms < 4 * 3_600_000
    }
}

/// The bell in each tab's toolbar: buddy activity, with an unread count.
struct ActivityToolbarItem: ToolbarContent {
    @Environment(AppModel.self) private var model

    var body: some ToolbarContent {
        ToolbarItem(placement: .topBarTrailing) {
            Button {
                model.showsActivity = true
            } label: {
                Label("Activity", systemImage: "bell")
            }
            .badge(model.unreadActivity)
            .accessibilityLabel(model.unreadActivity > 0 ? "Activity, \(model.unreadActivity) unread" : "Activity")
        }
    }
}
