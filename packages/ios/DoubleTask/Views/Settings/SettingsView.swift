import SwiftUI
import UserNotifications

struct SettingsView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        NavigationStack {
            Form {
                if let me = model.me {
                    ProfileSection(me: me)
                    if let buddy = me.buddy {
                        BuddySection(buddy: buddy, pairedAt: me.pairedAt)
                    }
                    NotificationsSection(prefs: me.prefs)
                }
                AppSection()
                AccountSection()
            }
            .appBackground()
            .navigationTitle("Settings")
            .navigationSubtitle("You & your buddy")
            .toolbar { ActivityToolbarItem() }
            .refreshable {
                try? await model.loadMe()
                await model.system.refreshNotificationStatus()
            }
        }
    }
}

// MARK: - Profile

private struct ProfileSection: View {
    @Environment(AppModel.self) private var model
    let me: Me

    @State private var name = ""
    @FocusState private var editingName: Bool

    private var deviceZone: String { TimeZone.current.identifier }

    var body: some View {
        Section {
            HStack(spacing: 14) {
                Avatar(name: me.name, who: .me, size: 56)
                VStack(alignment: .leading, spacing: 2) {
                    Text(me.name).font(.brandTitle3).lineLimit(1)
                    Text(me.email).font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
                    if !me.emailVerified {
                        Label("Not confirmed yet", systemImage: "exclamationmark.circle.fill")
                            .labelStyle(TightLabelStyle())
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(.orange)
                    }
                }
            }
            .padding(.vertical, 4)
            .surfaceRow()

            LabeledContent("Name") {
                TextField("Your name", text: $name)
                    .multilineTextAlignment(.trailing)
                    .textContentType(.name)
                    .submitLabel(.done)
                    .focused($editingName)
                    .onSubmit(saveName)
                    .onChange(of: name) { _, value in
                        if value.count > Limits.nameMax { name = String(value.prefix(Limits.nameMax)) }
                    }
            }
            .surfaceRow()

            NavigationLink {
                TimeZonePicker(selection: me.timezone) { zone in
                    Task { await save(timezone: zone) }
                }
            } label: {
                LabeledContent("Time Zone", value: Format.timeZoneName(me.timezone))
            }
            .surfaceRow()

            if deviceZone != me.timezone {
                Button {
                    Task { await save(timezone: deviceZone) }
                } label: {
                    Label("Use \(Format.timeZoneName(deviceZone))", systemImage: "location.fill")
                }
                .surfaceRow()
            }
        } header: {
            Text("Profile")
        } footer: {
            Text(deviceZone != me.timezone
                ? "Your device is set to \(Format.timeZoneName(deviceZone)). Your days, plan locks and reminders follow the time zone above."
                : "Your days, plan locks and reminders follow this time zone.")
        }
        .onAppear { name = me.name }
        .onChange(of: me.name) { _, value in if !editingName { name = value } }
        .onChange(of: editingName) { _, focused in if !focused { saveName() } }
    }

    private func saveName() {
        let trimmed = name.trimmingCharacters(in: .whitespaces)
        guard !trimmed.isEmpty else { name = me.name; return }
        guard trimmed != me.name else { return }
        Task {
            await model.saveProfile(name: trimmed)
            model.toasts.success("Saved")
        }
    }

    private func save(timezone: String) async {
        await model.saveProfile(timezone: timezone)
        model.toasts.success("Time zone updated", message: Format.timeZoneName(timezone))
    }
}

private struct TimeZonePicker: View {
    let selection: String
    let onSelect: (String) -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var query = ""

    private static let zones = TimeZone.knownTimeZoneIdentifiers

    var body: some View {
        let device = TimeZone.current.identifier
        let filtered = query.isEmpty
            ? Self.zones
            : Self.zones.filter { Format.timeZoneName($0).localizedCaseInsensitiveContains(query) }
        List {
            if query.isEmpty {
                Section("This device") {
                    row(device)
                }
            }
            Section {
                ForEach(filtered, id: \.self) { row($0) }
            }
        }
        .navigationTitle("Time Zone")
        .navigationBarTitleDisplayMode(.inline)
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "City or region")
        .overlay {
            if filtered.isEmpty { ContentUnavailableView.search(text: query) }
        }
    }

    private func row(_ zone: String) -> some View {
        Button {
            if zone != selection { onSelect(zone) }
            dismiss()
        } label: {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(Format.timeZoneName(zone)).foregroundStyle(.primary)
                    if let tz = TimeZone(identifier: zone) {
                        Text(tz.localizedName(for: .generic, locale: .current) ?? tz.abbreviation() ?? "")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
                Spacer()
                if zone == selection {
                    Image(systemName: "checkmark").fontWeight(.semibold).foregroundStyle(Palette.accent)
                }
            }
        }
    }
}

// MARK: - Buddy

private struct BuddySection: View {
    @Environment(AppModel.self) private var model
    let buddy: PublicUser
    let pairedAt: Double?

    @State private var confirming = false

    var body: some View {
        Section("Your buddy") {
            HStack(spacing: 14) {
                Avatar(name: buddy.name, who: .buddy, size: 48, online: model.overview?.buddy?.online)
                VStack(alignment: .leading, spacing: 2) {
                    Text(buddy.name).font(.brandHeadline)
                    if let pairedAt {
                        Text("Doubling up since \(Date(timeIntervalSince1970: pairedAt / 1000).formatted(date: .long, time: .omitted))")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                    Label(Format.timeZoneName(buddy.timezone), systemImage: "globe")
                        .labelStyle(TightLabelStyle())
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .padding(.vertical, 4)
            .surfaceRow()

            Button("Unpair from \(buddy.name)", systemImage: "heart.slash", role: .destructive) {
                confirming = true
            }
            .foregroundStyle(.red)
            .surfaceRow()
            .confirmationDialog("End your pairing with \(buddy.name)?", isPresented: $confirming, titleVisibility: .visible) {
                Button("Unpair", role: .destructive) {
                    Task { await model.unpair() }
                }
                Button("Keep \(buddy.name)", role: .cancel) {}
            } message: {
                Text("You'll stop seeing each other's tasks and notifications. Your own tasks and streak stay. You'll need a new buddy to keep using DoubleTask.")
            }
        }
    }
}

// MARK: - Notifications

private struct NotificationsSection: View {
    @Environment(AppModel.self) private var model
    @Environment(\.openURL) private var openURL
    let prefs: Prefs

    @State private var busy = false

    var body: some View {
        let status = model.system.notificationStatus
        let on = status == .authorized || status == .provisional || status == .ephemeral
        Section {
            HStack(spacing: 14) {
                Image(systemName: on ? "bell.badge.fill" : "bell.slash.fill")
                    .font(.body.weight(.semibold))
                    .foregroundStyle(on ? .white : .secondary)
                    .frame(width: 38, height: 38)
                    .background(on ? Palette.accent : Color(.tertiarySystemFill), in: Circle())
                VStack(alignment: .leading, spacing: 2) {
                    Text("Push Notifications").font(.headline)
                    Text(statusText(status)).font(.subheadline).foregroundStyle(.secondary)
                }
                Spacer(minLength: 8)
                switch status {
                case .notDetermined:
                    Button {
                        busy = true
                        Task {
                            await model.system.enableNotifications()
                            busy = false
                        }
                    } label: {
                        if busy { ProgressView() } else { Text("Turn On") }
                    }
                    .buttonStyle(.glassProminent)
                    .disabled(busy)
                case .denied:
                    Button("Settings") { openURL(URL(string: UIApplication.openNotificationSettingsURLString)!) }
                        .buttonStyle(.glass)
                default:
                    EmptyView()
                }
            }
            .padding(.vertical, 4)
            .surfaceRow()

            if on && !model.system.pushUnavailable {
                Button("Send a Test Notification", systemImage: "paperplane") {
                    Task { await model.system.sendTestNotification() }
                }
                .surfaceRow()
            }

            PrefToggle(title: "Buddy starts a task", detail: "Perfect moment to start one of yours.", key: \.notifyStart, name: "notifyStart", value: prefs.notifyStart)
            PrefToggle(title: "Buddy finishes a task", detail: "Including when they complete their whole day.", key: \.notifyFinish, name: "notifyFinish", value: prefs.notifyFinish)
            PrefToggle(title: "Cheers", detail: "Emoji high-fives from your buddy.", key: \.notifyCheer, name: "notifyCheer", value: prefs.notifyCheer)
            PrefToggle(title: "Planning reminders", detail: "At 9 PM if tomorrow is still empty, and when your buddy nudges you.", key: \.notifyReminder, name: "notifyReminder", value: prefs.notifyReminder)
        } header: {
            Text("Notifications")
        } footer: {
            if model.system.pushUnavailable {
                Text("This build of DoubleTask can't receive push notifications. You'll still see your buddy's activity while the app is open.")
            } else {
                Text("Body doubling works best when you feel each other's progress.")
            }
        }
        .task { await model.system.refreshNotificationStatus() }
    }

    private func statusText(_ status: UNAuthorizationStatus) -> String {
        switch status {
        case .authorized, .provisional, .ephemeral: "On for this iPhone."
        case .denied: "Turned off in iOS Settings."
        default: "Know when your buddy starts, finishes or cheers you on."
        }
    }
}

private struct PrefToggle: View {
    @Environment(AppModel.self) private var model
    let title: String
    let detail: String
    let key: WritableKeyPath<Prefs, Bool>
    let name: String
    let value: Bool

    var body: some View {
        Toggle(isOn: Binding(get: { value }, set: { model.setPref(key, name, $0) })) {
            Text(title)
            Text(detail)
        }
        .tint(Palette.accent)
        .surfaceRow()
    }
}

// MARK: - App

private struct AppSection: View {
    @AppStorage("appearance") private var appearance = Appearance.system
    @AppStorage("focusKeepAwake") private var keepAwake = true

    var body: some View {
        Section {
            Picker("Appearance", selection: $appearance) {
                ForEach(Appearance.allCases) { Text($0.label).tag($0) }
            }
            .surfaceRow()
            Toggle(isOn: $keepAwake) {
                Text("Keep screen awake")
                Text("In the focus room, while you're working on something.")
            }
            .tint(Palette.accent)
            .surfaceRow()
        } header: {
            Text("App")
        } footer: {
            Text("Add DoubleTask widgets from your Home Screen or Lock Screen: touch and hold an empty spot, then tap Edit. While you work on a task, its timer shows on your Lock Screen and in the Dynamic Island. To add a task from another app, share a link or some text to DoubleTask.")
        }
    }
}

private struct AccountSection: View {
    @Environment(AppModel.self) private var model
    @State private var confirming = false
    @State private var signingOut = false
    @State private var deletingAccount = false

    private var version: String {
        let info = Bundle.main.infoDictionary
        let short = info?["CFBundleShortVersionString"] as? String ?? "1.0"
        let build = info?["CFBundleVersion"] as? String ?? "1"
        return "\(short) (\(build))"
    }

    var body: some View {
        Section {
            LabeledContent("Server", value: model.serverURL.host() ?? model.serverURL.absoluteString)
                .surfaceRow()
            LabeledContent("Version", value: version)
                .surfaceRow()
        } header: {
            Text("About")
        }

        Section {
            Button(role: .destructive) {
                confirming = true
            } label: {
                HStack {
                    Spacer()
                    if signingOut { ProgressView() } else { Text("Sign Out") }
                    Spacer()
                }
                // The separator starts where the text does, which is mid-row here: start it at the row's edge.
                .alignmentGuide(.listRowSeparatorLeading) { _ in 0 }
            }
            .foregroundStyle(.red)
            .disabled(signingOut)
            .surfaceRow()
            .confirmationDialog("Sign out of DoubleTask?", isPresented: $confirming, titleVisibility: .visible) {
                Button("Sign Out", role: .destructive) {
                    signingOut = true
                    Task {
                        await model.signOut()
                        signingOut = false
                    }
                }
            } message: {
                if model.outbox.isEmpty {
                    Text("You'll stop getting notifications on this iPhone until you sign in again.")
                } else {
                    Text("\(Format.plural(model.outbox.count, "change")) you made offline haven't synced yet and will be lost. You'll also stop getting notifications on this iPhone until you sign in again.")
                }
            }

            Button(role: .destructive) {
                deletingAccount = true
            } label: {
                HStack {
                    Spacer()
                    Text("Delete Account")
                    Spacer()
                }
                .alignmentGuide(.listRowSeparatorLeading) { _ in 0 }
            }
            .foregroundStyle(.red)
            .disabled(signingOut)
            .surfaceRow()
            .sheet(isPresented: $deletingAccount) { DeleteAccountSheet() }
        } footer: {
            Text("Made for two. Plan tomorrow together, then get it done side by side.")
                .frame(maxWidth: .infinity)
                .multilineTextAlignment(.center)
                .padding(.top, 12)
        }
    }
}
