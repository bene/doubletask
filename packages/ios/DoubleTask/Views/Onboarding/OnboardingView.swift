import SwiftUI

/// After sign-up: add your buddy, then turn on notifications. DoubleTask works in pairs, so there's no skipping step one.
struct OnboardingView: View {
    @Environment(AppModel.self) private var model
    @State private var deletingAccount = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    if let me = model.me {
                        StepIndicator(step: me.buddy == nil ? 1 : 2)
                        if let buddy = me.buddy {
                            StayInSync(me: me, buddy: buddy)
                                .transition(.asymmetric(insertion: .move(edge: .trailing), removal: .opacity).combined(with: .opacity))
                        } else {
                            AddBuddy(me: me)
                                .transition(.opacity)
                        }
                    }
                }
                .padding(.horizontal, 24)
                .padding(.vertical, 8)
                .frame(maxWidth: 520)
                .frame(maxWidth: .infinity)
                .animation(.smooth, value: model.me?.buddy?.id)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(Palette.background.ignoresSafeArea())
            .toolbar {
                if model.me?.buddy == nil {
                    ToolbarItem(placement: .topBarTrailing) {
                        Menu("More", systemImage: "ellipsis") {
                            Button("Sign Out", systemImage: "rectangle.portrait.and.arrow.right", role: .destructive) {
                                Task { await model.signOut() }
                            }
                            Button("Delete Account", systemImage: "trash", role: .destructive) {
                                deletingAccount = true
                            }
                        }
                    }
                }
            }
            .sheet(isPresented: $deletingAccount) { DeleteAccountSheet() }
        }
        .tint(Palette.accent)
    }
}

private struct StepIndicator: View {
    let step: Int

    var body: some View {
        HStack(spacing: 8) {
            ForEach(Array(["Add your buddy", "Stay in sync"].enumerated()), id: \.offset) { index, label in
                let n = index + 1
                if index > 0 {
                    Capsule().fill(n <= step ? Palette.accent : Color(.separator)).frame(width: 24, height: 2)
                }
                HStack(spacing: 6) {
                    ZStack {
                        Circle().fill(n <= step ? Palette.accent : Color(.tertiarySystemFill))
                        if n < step {
                            Image(systemName: "checkmark").font(.caption2.weight(.heavy)).foregroundStyle(.white)
                        } else {
                            Text("\(n)").font(.caption.weight(.bold)).foregroundStyle(n == step ? .white : .secondary)
                        }
                    }
                    .frame(width: 24, height: 24)
                    Text(label)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(n <= step ? .primary : .secondary)
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Step \(step) of 2")
    }
}

// MARK: - Step 1

private struct AddBuddy: View {
    @Environment(AppModel.self) private var model
    let me: Me

    @State private var code = ""
    @State private var pairing = false
    @State private var scanning = false
    @State private var copied = false

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            VStack(alignment: .leading, spacing: 8) {
                Text("Add your buddy").font(.brand(32, .extraBold, relativeTo: .largeTitle)).accessibilityAddTraits(.isHeader)
                Text("DoubleTask works in pairs: you both plan tomorrow by 10 PM and see each other's progress. Who's your accountability partner?")
                    .foregroundStyle(.secondary)
            }

            // Invite
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Invite them").font(.brandHeadline)
                    Text("They'll be paired with you as soon as they sign up.").font(.subheadline).foregroundStyle(.secondary)
                }
                HStack(spacing: 18) {
                    if let link = model.inviteLink {
                        QRCodeView(text: link.absoluteString)
                            .frame(width: 116, height: 116)
                            .padding(8)
                            .background(.white, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                            .shadow(color: .black.opacity(0.08), radius: 8, y: 2)
                            .accessibilityLabel("QR code with your invite link")
                    }
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Your code")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(.secondary)
                            .textCase(.uppercase)
                        Text(me.inviteCode)
                            .font(.system(size: 30, weight: .bold, design: .monospaced))
                            .tracking(4)
                            .minimumScaleFactor(0.6)
                            .lineLimit(1)
                            .textSelection(.enabled)
                            .accessibilityLabel(me.inviteCode.map(String.init).joined(separator: " "))
                        Text("Scan in person, or share the link.").font(.caption).foregroundStyle(.secondary)
                    }
                }
                if let link = model.inviteLink {
                    HStack(spacing: 10) {
                        ShareLink(
                            item: link,
                            subject: Text("Be my DoubleTask buddy"),
                            message: Text("\(me.name) wants to plan and get things done together with you on DoubleTask.")
                        ) {
                            Label("Share Invite", systemImage: "square.and.arrow.up").frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.glassProminent)
                        Button {
                            UIPasteboard.general.url = link
                            withAnimation { copied = true }
                            Haptics.success()
                            Task {
                                try? await Task.sleep(for: .seconds(2))
                                withAnimation { copied = false }
                            }
                        } label: {
                            Image(systemName: copied ? "checkmark" : "doc.on.doc")
                                .contentTransition(.symbolEffect(.replace))
                                .frame(width: 24)
                        }
                        .buttonStyle(.glass)
                        .accessibilityLabel(copied ? "Copied" : "Copy invite link")
                    }
                    .controlSize(.large)
                }
                HStack(spacing: 8) {
                    ProgressView().controlSize(.small)
                    Text("Waiting for your buddy to join…")
                }
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .accessibilityElement(children: .combine)
            }
            .card(padding: 20, tint: Palette.accent)

            // Their code
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Got their code?").font(.brandHeadline)
                    Text("If your buddy already has an account, enter their 6-character code.").font(.subheadline).foregroundStyle(.secondary)
                }
                InviteCodeField(code: $code, disabled: pairing)
                    .onChange(of: code) { _, value in
                        if value.count == 6 { pair(value) }
                    }
                if QRScanner.isAvailable {
                    Button {
                        scanning = true
                    } label: {
                        Label("Scan Their QR Code", systemImage: "qrcode.viewfinder").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.glass)
                    .controlSize(.large)
                }
            }
            .card(padding: 20, tint: Palette.buddy)
        }
        .sheet(isPresented: $scanning) {
            QRScannerSheet { scanned in
                scanning = false
                if let found = InviteCodeParser.code(in: scanned) {
                    code = found
                } else {
                    model.toasts.warning("That's not a DoubleTask invite", message: "Scan the QR code on your buddy's “Add your buddy” screen.")
                }
            }
        }
    }

    private func pair(_ value: String) {
        guard !pairing else { return }
        if value == me.inviteCode {
            model.toasts.warning("That's your own code", message: "Enter your buddy's code, or share yours with them.")
            code = ""
            return
        }
        pairing = true
        Task {
            do {
                try await model.pair(code: value)
            } catch {
                model.toasts.error(error)
                code = ""
            }
            pairing = false
        }
    }
}

/// Six boxes, like a one-time code field. Typing, pasting and AutoFill all work through the hidden text field.
struct InviteCodeField: View {
    @Binding var code: String
    var disabled = false
    @FocusState private var focused: Bool

    var body: some View {
        ZStack {
            // Nearly invisible (fully transparent views can't take focus); the boxes below show what's typed.
            TextField("", text: $code)
                .textInputAutocapitalization(.characters)
                .autocorrectionDisabled()
                .keyboardType(.asciiCapable)
                .textContentType(.oneTimeCode)
                .focused($focused)
                .opacity(0.02)
                .disabled(disabled)
                .accessibilityLabel("Buddy's invite code")
                .onChange(of: code) { _, value in
                    let clean = String(value.uppercased().filter { $0.isASCII && ($0.isLetter || $0.isNumber) }.prefix(6))
                    if clean != value { code = clean }
                }

            HStack(spacing: 8) {
                ForEach(0..<6, id: \.self) { i in
                    if i == 3 {
                        Capsule().fill(Color(.separator)).frame(width: 10, height: 2)
                    }
                    box(i)
                }
            }
            .allowsHitTesting(false)
            .accessibilityHidden(true)
        }
        .frame(maxWidth: .infinity)
        .contentShape(Rectangle())
        .onTapGesture { focused = true }
        .opacity(disabled ? 0.6 : 1)
        .overlay {
            if disabled { ProgressView() }
        }
    }

    private func box(_ i: Int) -> some View {
        let chars = Array(code)
        let active = focused && (i == chars.count || (i == 5 && chars.count == 6))
        return Text(i < chars.count ? String(chars[i]) : " ")
            .font(.system(size: 24, weight: .bold, design: .monospaced))
            .frame(maxWidth: 46, minHeight: 54)
            .background(Palette.surfaceSecondary, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .strokeBorder(active ? Palette.accent : Color.clear, lineWidth: 2)
            }
            .animation(.snappy(duration: 0.15), value: active)
    }
}

enum InviteCodeParser {
    /// The code in a scanned invite link (`…/join/ABC123`), or a bare 6-character code.
    static func code(in text: String) -> String? {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if let url = URL(string: trimmed), url.pathComponents.count >= 2 {
            let parts = url.pathComponents.filter { $0 != "/" }
            if let index = parts.firstIndex(of: "join"), index + 1 < parts.count { return valid(parts[index + 1]) }
            if url.scheme == "doubletask", url.host() == "join", let first = parts.first { return valid(first) }
        }
        return valid(trimmed)
    }

    private static func valid(_ code: String) -> String? {
        let upper = code.uppercased()
        return upper.count == 6 && upper.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber) } ? upper : nil
    }
}

// MARK: - Step 2

private struct StayInSync: View {
    @Environment(AppModel.self) private var model
    @Environment(\.openURL) private var openURL
    let me: Me
    let buddy: PublicUser

    @State private var busy = false

    var body: some View {
        let status = model.system.notificationStatus
        VStack(alignment: .leading, spacing: 20) {
            HStack(spacing: -14) {
                Avatar(name: me.name, who: .me, size: 72)
                    .overlay(Circle().stroke(Palette.background, lineWidth: 4))
                Avatar(name: buddy.name, who: .buddy, size: 72)
                    .overlay(Circle().stroke(Palette.background, lineWidth: 4))
            }
            VStack(alignment: .leading, spacing: 8) {
                Text("You're paired with \(buddy.name)!").font(.brand(32, .extraBold, relativeTo: .largeTitle)).accessibilityAddTraits(.isHeader)
                Text("When \(buddy.name) starts or finishes a task, you'll know — that little nudge is what makes body doubling work.")
                    .foregroundStyle(.secondary)
            }

            switch status {
            case .authorized, .provisional, .ephemeral:
                Label("Notifications are on", systemImage: "checkmark.circle.fill")
                    .font(.headline)
                    .foregroundStyle(.green)
            default:
                HStack(spacing: 14) {
                    Image(systemName: "bell.badge.fill")
                        .font(.title3)
                        .foregroundStyle(Palette.accent)
                        .frame(width: 46, height: 46)
                        .background(Palette.soft(.me), in: Circle())
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Turn on notifications").font(.headline)
                        Text(status == .denied ? "Turned off — enable them in iOS Settings." : "Starts, finishes, cheers & reminders.")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                    Spacer(minLength: 4)
                    if status == .denied {
                        Button("Settings") { openURL(URL(string: UIApplication.openNotificationSettingsURLString)!) }
                            .buttonStyle(.glass)
                    } else {
                        Button {
                            busy = true
                            Task {
                                await model.system.enableNotifications()
                                busy = false
                            }
                        } label: {
                            if busy { ProgressView() } else { Text("Enable") }
                        }
                        .buttonStyle(.glassProminent)
                        .disabled(busy)
                    }
                }
                .card()
            }

            HStack(spacing: 14) {
                Image(systemName: "square.grid.2x2.fill")
                    .font(.title3)
                    .foregroundStyle(Palette.buddy)
                    .frame(width: 46, height: 46)
                    .background(Palette.soft(.buddy), in: Circle())
                VStack(alignment: .leading, spacing: 2) {
                    Text("Add a widget").font(.headline)
                    Text("Keep your day and \(buddy.name)'s progress on your Home Screen.")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
            }
            .card()

            Button {
                model.finishOnboarding()
            } label: {
                Label("Let's Go", systemImage: "arrow.right")
                    .labelStyle(TrailingIconLabelStyle())
                    .font(.headline)
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.glassProminent)
            .controlSize(.large)
            .padding(.top, 4)
        }
        .task { await model.system.refreshNotificationStatus() }
    }
}

private struct TrailingIconLabelStyle: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 8) {
            configuration.title
            configuration.icon
        }
    }
}

// MARK: - Joining from a link

/// Opened from an invite link or scanned code while signed in.
struct JoinInviteSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let code: String

    @State private var inviter: InvitePreview?
    @State private var failure: String?
    @State private var pairing = false

    var body: some View {
        NavigationStack {
            VStack(spacing: 20) {
                if let failure {
                    ContentUnavailableView {
                        Label("This invite doesn't work", systemImage: "link.badge.plus")
                    } description: {
                        Text(failure)
                    }
                } else if code == model.me?.inviteCode {
                    ContentUnavailableView {
                        Label("That's your own invite", systemImage: "person.crop.circle")
                    } description: {
                        Text("Share this link with your buddy — they'll be paired with you when they open it.")
                    }
                } else if let inviter {
                    Spacer(minLength: 0)
                    HStack(spacing: -16) {
                        Avatar(name: inviter.name, who: .buddy, size: 84)
                            .overlay(Circle().stroke(Palette.background, lineWidth: 4))
                        if let me = model.me {
                            Avatar(name: me.name, who: .me, size: 84)
                                .overlay(Circle().stroke(Palette.background, lineWidth: 4))
                        }
                    }
                    VStack(spacing: 8) {
                        Text("\(inviter.name) invited you").font(.brandTitle)
                        Text(inviter.available
                            ? "Plan your days together, work side by side and keep each other's streaks alive."
                            : "\(inviter.name) already has a buddy.")
                            .foregroundStyle(.secondary)
                    }
                    .multilineTextAlignment(.center)
                    Spacer(minLength: 0)
                    if inviter.available {
                        if let buddy = model.me?.buddy {
                            Text("You're already paired with \(buddy.name). Unpair in Settings first.")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                                .multilineTextAlignment(.center)
                        } else {
                            Button {
                                pair()
                            } label: {
                                ZStack {
                                    Label("Pair with \(inviter.name)", systemImage: "heart.circle.fill").opacity(pairing ? 0 : 1)
                                    if pairing { ProgressView().tint(.white) }
                                }
                                .font(.headline)
                                .frame(maxWidth: .infinity)
                            }
                            .buttonStyle(.glassProminent)
                            .tint(Palette.buddy)
                            .controlSize(.large)
                            .disabled(pairing)
                        }
                    }
                } else {
                    ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .padding(24)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Palette.background.ignoresSafeArea())
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close", systemImage: "xmark") { dismiss() }
                }
            }
        }
        .presentationDetents([.medium, .large])
        .task {
            do {
                inviter = try await model.invitePreview(code)
            } catch {
                failure = (error as? APIError)?.isOffline == true ? error.localizedDescription : "Ask your buddy to send a fresh link."
            }
        }
    }

    private func pair() {
        pairing = true
        Task {
            do {
                try await model.pair(code: code)
                dismiss()
            } catch {
                model.toasts.error(error)
            }
            pairing = false
        }
    }
}
