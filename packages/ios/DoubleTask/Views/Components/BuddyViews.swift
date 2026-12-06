import SwiftUI

/// A heart that opens a row of emoji; picking one sends it to your buddy, with a little float-up as confirmation.
struct CheerButton: View {
    @Environment(AppModel.self) private var model
    let taskId: String?
    let label: String
    var prominent = false

    @State private var open = false
    @State private var sent: (emoji: String, id: UUID)?

    var body: some View {
        Button {
            open = true
        } label: {
            if prominent {
                Label("Cheer", systemImage: "heart.fill")
                    .font(.subheadline.weight(.semibold))
            } else {
                Image(systemName: "heart")
                    .font(.body.weight(.semibold))
                    .frame(width: 34, height: 34)
                    .foregroundStyle(Palette.buddy)
                    .background(Palette.soft(.buddy), in: Circle())
            }
        }
        .buttonStyle(CheerButtonStyle(prominent: prominent))
        .accessibilityLabel(label)
        .popover(isPresented: $open, arrowEdge: .top) {
            HStack(spacing: 2) {
                ForEach(cheerEmojis, id: \.self) { emoji in
                    Button {
                        model.cheer(emoji, taskId: taskId)
                        open = false
                        withAnimation { sent = (emoji, UUID()) }
                    } label: {
                        Text(emoji).font(.system(size: 30)).frame(width: 46, height: 46)
                    }
                    .buttonStyle(EmojiButtonStyle())
                    .accessibilityLabel("Send \(emoji)")
                }
            }
            .padding(6)
            .presentationCompactAdaptation(.popover)
        }
        .overlay {
            if let sent {
                FloatingEmoji(emoji: sent.emoji) { self.sent = nil }
                    .id(sent.id)
            }
        }
    }
}

private struct CheerButtonStyle: ButtonStyle {
    let prominent: Bool

    func makeBody(configuration: Configuration) -> some View {
        if prominent {
            configuration.label
                .padding(.horizontal, 16)
                .padding(.vertical, 10)
                .foregroundStyle(.white)
                .background(Palette.buddy, in: Capsule())
                .scaleEffect(configuration.isPressed ? 0.94 : 1)
                .animation(.spring(duration: 0.2), value: configuration.isPressed)
        } else {
            configuration.label
                .scaleEffect(configuration.isPressed ? 0.88 : 1)
                .animation(.spring(duration: 0.2), value: configuration.isPressed)
        }
    }
}

private struct EmojiButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 1.3 : 1)
            .animation(.spring(duration: 0.2, bounce: 0.5), value: configuration.isPressed)
    }
}

private struct FloatingEmoji: View {
    let emoji: String
    let done: () -> Void
    @State private var up = false

    var body: some View {
        Text(emoji)
            .font(.system(size: 30))
            .offset(y: up ? -70 : -10)
            .opacity(up ? 0 : 1)
            .scaleEffect(up ? 1.4 : 0.8)
            .allowsHitTesting(false)
            .onAppear {
                withAnimation(.easeOut(duration: 1)) { up = true } completion: { done() }
            }
    }
}

/// The heart of body doubling: what is my buddy doing *right now*?
struct BuddyLiveCard: View {
    @Environment(AppModel.self) private var model
    let buddy: PersonOverview
    var onOpen: () -> Void = {}

    var body: some View {
        let tasks = buddy.today.tasks
        let current = tasks.first(where: \.isDoing)
        Ticking(interval: 15) { now in
            HStack(spacing: 14) {
                Button(action: onOpen) {
                    HStack(spacing: 14) {
                        Avatar(name: buddy.user.name, who: .buddy, size: 54, online: buddy.online, working: current != nil)
                        VStack(alignment: .leading, spacing: 2) {
                            HStack(spacing: 6) {
                                Text(buddy.user.name).font(.brandHeadline).lineLimit(1)
                                Text(Format.presence(online: buddy.online, lastSeenAt: buddy.lastSeenAt, now: now))
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                    .lineLimit(1)
                            }
                            status(current: current, tasks: tasks, now: now)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityHint("Shows \(buddy.user.name)'s tasks")

                VStack(spacing: 8) {
                    ProgressRing(progress: tasks.isEmpty ? 0 : Double(tasks.doneCount) / Double(tasks.count), who: .buddy, lineWidth: 5) {
                        Text("\(tasks.doneCount)/\(tasks.count)")
                            .font(.brand(13, .extraBold, relativeTo: .caption))
                            .monospacedDigit()
                    }
                    .frame(width: 50, height: 50)
                    .accessibilityLabel("\(buddy.user.name): \(tasks.doneCount) of \(tasks.count) done")
                    CheerButton(taskId: current?.id, label: "Cheer \(buddy.user.name) on")
                }
            }
            .card(tint: current != nil ? Palette.buddy : nil)
            .overlay {
                if current != nil { ShineBorder(color: Palette.buddy) }
            }
        }
    }

    @ViewBuilder private func status(current: TaskItem?, tasks: [TaskItem], now: Date) -> some View {
        if let current {
            Text("Working on").font(.caption2.weight(.bold)).foregroundStyle(.secondary).textCase(.uppercase)
            Text(current.title).font(.subheadline.weight(.semibold)).lineLimit(2)
            Text("for \(Format.duration(now.ms - (current.startedAt ?? now.ms)))")
                .font(.footnote)
                .monospacedDigit()
                .foregroundStyle(.secondary)
        } else if tasks.isEmpty {
            Label("No plan for today", systemImage: "sparkles").font(.subheadline).foregroundStyle(.secondary)
        } else if tasks.doneCount == tasks.count {
            Label("Finished everything today!", systemImage: "party.popper.fill")
                .font(.subheadline.weight(.semibold))
                .symbolRenderingMode(.multicolor)
        } else {
            Label("Taking a break · \(tasks.count - tasks.doneCount) to go", systemImage: "cup.and.saucer.fill")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
    }
}

/// A light running around the card's edge while your buddy is working.
struct ShineBorder: View {
    let color: Color
    @State private var angle = 0.0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        RoundedRectangle(cornerRadius: 24, style: .continuous)
            .strokeBorder(
                AngularGradient(
                    colors: [color.opacity(0), color.opacity(0.9), color.opacity(0)],
                    center: .center,
                    startAngle: .degrees(angle),
                    endAngle: .degrees(angle + 120)
                ),
                lineWidth: 2
            )
            .allowsHitTesting(false)
            .onAppear {
                guard !reduceMotion else { return }
                withAnimation(.linear(duration: 3).repeatForever(autoreverses: false)) { angle = 360 }
            }
    }
}
