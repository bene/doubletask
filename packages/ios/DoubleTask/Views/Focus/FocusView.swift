import SwiftUI

/// A side-by-side stopwatch view of you and your buddy. Leave it open while you work.
struct FocusView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @Environment(\.verticalSizeClass) private var verticalSizeClass
    @AppStorage("focusKeepAwake") private var keepAwake = true
    @State private var fullScreen = false

    private var working: Bool { model.overview?.me.today.tasks.contains(where: \.isDoing) ?? false }
    private var sideBySide: Bool { horizontalSizeClass == .regular || verticalSizeClass == .compact }

    var body: some View {
        NavigationStack {
            ScrollView {
                if let overview = model.overview {
                    VStack(spacing: 18) {
                        if model.showsSyncBanner { SyncBanner() }
                        let layout = sideBySide ? AnyLayout(HStackLayout(alignment: .top, spacing: 16)) : AnyLayout(VStackLayout(spacing: 16))
                        layout {
                            MyFocusCard(me: overview.me)
                            if let buddy = overview.buddy {
                                BuddyFocusCard(buddy: buddy)
                            }
                        }
                        Text("Body doubling: just knowing someone is working with you makes starting easier. Leave this open while you work.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                            .multilineTextAlignment(.center)
                            .padding(.horizontal)
                    }
                    .padding()
                    .frame(maxWidth: 900)
                    .frame(maxWidth: .infinity)
                }
            }
            .appBackground()
            .navigationTitle("Focus room")
            .navigationSubtitle("Working alongside \(model.overview?.buddy?.user.name ?? "your buddy")")
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Toggle(isOn: $keepAwake) {
                        Label("Keep Screen Awake", systemImage: keepAwake ? "sun.max.fill" : "moon.zzz")
                    }
                    .toggleStyle(.button)
                    Button("Full Screen", systemImage: "arrow.up.left.and.arrow.down.right") {
                        withAnimation(.smooth) { fullScreen = true }
                    }
                }
            }
            .toolbar(fullScreen ? .hidden : .automatic, for: .navigationBar)
            .toolbar(fullScreen ? .hidden : .automatic, for: .tabBar)
        }
        .statusBarHidden(fullScreen)
        .persistentSystemOverlays(fullScreen ? .hidden : .automatic)
        .overlay(alignment: .topTrailing) {
            if fullScreen {
                Button("Exit Full Screen", systemImage: "arrow.down.right.and.arrow.up.left") {
                    withAnimation(.smooth) { fullScreen = false }
                }
                .labelStyle(.iconOnly)
                .font(.title3)
                .buttonStyle(.glass)
                .padding()
                .transition(.opacity)
            }
        }
        .onAppear(perform: updateIdleTimer)
        .onDisappear {
            UIApplication.shared.isIdleTimerDisabled = false
            fullScreen = false
        }
        .onChange(of: keepAwake) { updateIdleTimer() }
        .onChange(of: working) { updateIdleTimer() }
    }

    /// The screen stays on while you're working on something, if you want it to.
    private func updateIdleTimer() {
        UIApplication.shared.isIdleTimerDisabled = keepAwake && working
    }
}

private struct Stopwatch: View {
    let since: Double?
    var size: CGFloat = 56

    #if DEBUG
    /// For screenshots (packages/marketing): `DOUBLETASK_SCREENSHOTS=1` keeps the digits from being caught mid-roll.
    private static let rollsDigits = ProcessInfo.processInfo.environment["DOUBLETASK_SCREENSHOTS"] == nil
    #else
    private static let rollsDigits = true
    #endif

    var body: some View {
        Ticking(interval: 1) { now in
            Text(Format.clock(now.ms - (since ?? now.ms)))
                .font(.brand(size, .extraBold, relativeTo: .largeTitle))
                .monospacedDigit()
                .contentTransition(.numericText(countsDown: false))
                .animation(Self.rollsDigits ? .default : nil, value: Int(now.timeIntervalSince1970))
                .accessibilityLabel("Time on this task: \(Format.duration(now.ms - (since ?? now.ms)))")
        }
    }
}

private struct MyFocusCard: View {
    @Environment(AppModel.self) private var model
    let me: PersonOverview

    var body: some View {
        let tasks = me.today.tasks
        let next = tasks.filter { $0.status == .todo }
        VStack(spacing: 18) {
            if let current = tasks.first(where: \.isDoing) {
                Text("You're on").font(.caption.weight(.bold)).foregroundStyle(Palette.accent).textCase(.uppercase)
                Text(current.title).font(.brandTitle2).multilineTextAlignment(.center)
                Stopwatch(since: current.startedAt)
                HStack(spacing: 10) {
                    Button {
                        model.setStatus(current, .done)
                    } label: {
                        Label("Done", systemImage: "checkmark").frame(minWidth: 90)
                    }
                    .buttonStyle(.glassProminent)
                    Button {
                        model.setStatus(current, .todo)
                    } label: {
                        Label("Pause", systemImage: "pause.fill").frame(minWidth: 90)
                    }
                    .buttonStyle(.glass)
                }
                .controlSize(.large)
            } else if !tasks.isEmpty && next.isEmpty {
                Image(systemName: "party.popper.fill").font(.system(size: 48)).symbolRenderingMode(.multicolor)
                Text("All done for today").font(.brandTitle2)
                Text("Stick around and keep your buddy company — it helps more than you think.")
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
            } else if next.isEmpty {
                Image(systemName: "calendar.badge.plus").font(.system(size: 40)).foregroundStyle(Palette.accent)
                Text("No tasks today").font(.brandTitle3)
                Button("Plan Tomorrow") { model.tab = .plan }
                    .buttonStyle(.glassProminent)
            } else {
                Text("Pick what's next").font(.caption.weight(.bold)).foregroundStyle(.secondary).textCase(.uppercase)
                VStack(spacing: 8) {
                    ForEach(next.prefix(5)) { task in
                        Button {
                            model.setStatus(task, .doing)
                        } label: {
                            HStack(spacing: 12) {
                                Image(systemName: "play.fill").foregroundStyle(Palette.accent)
                                Text(task.title).foregroundStyle(.primary).lineLimit(2).multilineTextAlignment(.leading)
                                Spacer(minLength: 0)
                            }
                            .padding(.horizontal, 16)
                            .padding(.vertical, 14)
                            .background(Palette.surfaceSecondary, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                        }
                        .buttonStyle(.plain)
                        .accessibilityHint("Starts it. Your buddy gets notified.")
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, minHeight: 300)
        .card(padding: 24, tint: Palette.accent)
    }
}

private struct BuddyFocusCard: View {
    let buddy: PersonOverview

    var body: some View {
        let name = buddy.user.name
        let current = buddy.today.tasks.first(where: \.isDoing)
        let left = buddy.today.tasks.filter { !$0.isDone }.count
        VStack(spacing: 14) {
            Avatar(name: name, who: .buddy, size: 76, online: buddy.online, working: current != nil)
            if let current {
                Text("\(name) is on").font(.caption.weight(.bold)).foregroundStyle(Palette.buddy).textCase(.uppercase)
                Text(current.title).font(.brandTitle3).multilineTextAlignment(.center)
                Stopwatch(since: current.startedAt, size: 44)
                    .foregroundStyle(.primary.opacity(0.85))
            } else {
                Label(
                    left == 0 && !buddy.today.tasks.isEmpty ? "\(name) is done for today" : "\(name) is taking a break",
                    systemImage: "cup.and.saucer.fill"
                )
                .font(.headline)
                Ticking(interval: 15) { now in
                    Text(buddy.online || buddy.lastSeenAt != nil
                        ? Format.presence(online: buddy.online, lastSeenAt: buddy.lastSeenAt, now: now).capitalizedFirst
                        : "Not in the app right now")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
            }
            CheerButton(taskId: current?.id, label: "Cheer \(name) on", prominent: true)
        }
        .frame(maxWidth: .infinity, minHeight: 300)
        .card(padding: 24, tint: Palette.buddy)
        .accessibilityElement(children: .contain)
    }
}

extension String {
    var capitalizedFirst: String { prefix(1).uppercased() + dropFirst() }
}
