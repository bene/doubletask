import SwiftUI

/// Picks how a task repeats, like Reminders: tap a preset and you're done, or build your own under Custom.
/// `anchor` is the day the repeat starts from; `from` is where "next" dates start (today, for older repeats).
struct RepeatEditor: View {
    let anchor: String
    var from: String?
    let value: Repeat?
    var title: String?
    let onSave: (Repeat?) -> Void

    @Environment(\.dismiss) private var dismiss

    private var presets: [(id: String, label: String, rule: Repeat?)] { RepeatCopy.presets(anchor: anchor) }
    private var selectedPreset: String? { presets.first { Repeat.same($0.rule, value, start: anchor) }?.id }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    ForEach(presets, id: \.id) { preset in
                        Button {
                            save(preset.rule)
                        } label: {
                            HStack {
                                Text(preset.label).foregroundStyle(.primary)
                                Spacer()
                                if selectedPreset == preset.id {
                                    Image(systemName: "checkmark").fontWeight(.semibold).foregroundStyle(Palette.accent)
                                }
                            }
                        }
                    }
                }
                Section {
                    NavigationLink {
                        CustomRepeatEditor(anchor: anchor, from: from ?? anchor, value: value) { save($0) }
                    } label: {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Custom")
                                if selectedPreset == nil, let value {
                                    Text(RepeatCopy.describe(value, start: anchor)).font(.caption).foregroundStyle(.secondary)
                                }
                            }
                            Spacer()
                            if selectedPreset == nil {
                                Image(systemName: "checkmark").fontWeight(.semibold).foregroundStyle(Palette.accent)
                            }
                        }
                    }
                }
            }
            .navigationTitle("Repeat")
            .navigationSubtitle(title ?? "")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel", systemImage: "xmark") { dismiss() }
                }
            }
        }
        .presentationDetents([.medium, .large])
        .tint(Palette.accent)
    }

    private func save(_ rule: Repeat?) {
        dismiss()
        if !Repeat.same(rule, value, start: anchor) { onSave(rule) }
    }
}

/// The custom rule builder, with a live summary and the next few days it lands on.
private struct CustomRepeatEditor: View {
    let anchor: String
    let from: String
    let onSave: (Repeat) -> Void

    @State private var draft: Draft

    init(anchor: String, from: String, value: Repeat?, onSave: @escaping (Repeat) -> Void) {
        self.anchor = anchor
        self.from = from
        self.onSave = onSave
        _draft = State(initialValue: Draft(value, anchor: anchor))
    }

    var body: some View {
        let rule = draft.rule
        let next = rule.upcoming(start: anchor, from: from)
        Form {
            Section {
                Picker("Frequency", selection: $draft.freq) {
                    ForEach(RepeatFreq.allCases, id: \.self) { Text($0.label).tag($0) }
                }
                .pickerStyle(.segmented)
                .listRowBackground(Color.clear)
                .listRowInsets(EdgeInsets())
            }

            Section {
                Stepper(value: $draft.interval, in: 1...Repeat.maxInterval) {
                    Text("Every \(draft.interval == 1 ? draft.freq.unit : "\(draft.interval) \(draft.freq.unit)s")")
                        .monospacedDigit()
                }
            }

            switch draft.freq {
            case .weekly:
                Section("On") {
                    HStack(spacing: 6) {
                        ForEach(RepeatCopy.week, id: \.self) { day in
                            DayToggle(label: String(RepeatCopy.weekdayNames[day].prefix(2)), selected: draft.weekdays.contains(day)) {
                                draft.weekdays = Draft.toggle(draft.weekdays, day)
                            }
                            .accessibilityLabel(RepeatCopy.weekdayNames[day])
                        }
                    }
                    .padding(.vertical, 4)
                }
            case .monthly:
                Section {
                    Picker("Which days", selection: $draft.monthMode) {
                        Text("Each").tag(Draft.MonthMode.each)
                        Text("On the…").tag(Draft.MonthMode.on)
                    }
                    .pickerStyle(.segmented)
                    if draft.monthMode == .each {
                        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: 7), spacing: 6) {
                            ForEach(1...31, id: \.self) { day in
                                DayToggle(label: "\(day)", selected: draft.monthDays.contains(day)) {
                                    draft.monthDays = Draft.toggle(draft.monthDays, day)
                                }
                                .accessibilityLabel(RepeatCopy.ordinalSuffix(day))
                            }
                        }
                        .padding(.vertical, 4)
                    } else {
                        Picker("Which one", selection: $draft.ordinal.nth) {
                            ForEach([1, 2, 3, 4, 5, -1], id: \.self) { Text(RepeatCopy.ordinalNames[$0]!.capitalized).tag($0) }
                        }
                        Picker("Day", selection: $draft.ordinal.weekday) {
                            ForEach(RepeatCopy.week, id: \.self) { Text(RepeatCopy.weekdayNames[$0]).tag(Optional($0)) }
                            Text("Day of the month").tag(Int?.none)
                        }
                    }
                } footer: {
                    if draft.monthMode == .each && draft.monthDays.contains(where: { $0 > 28 }) {
                        Text("In shorter months, days past the end land on the last day.")
                    }
                }
            case .yearly:
                Section {
                    LabeledContent("On", value: Format.longDate(anchor).split(separator: ",").dropFirst().joined(separator: ",").trimmingCharacters(in: .whitespaces))
                }
            case .daily:
                EmptyView()
            }

            Section("Ends") {
                Toggle("End Repeat", isOn: Binding(
                    get: { draft.until != nil },
                    set: { draft.until = $0 ? DayKey.adding(30, to: anchor) : nil }
                ))
                if let until = draft.until {
                    DatePicker(
                        "Last Day",
                        selection: Binding(get: { LocalDay.date(until) }, set: { draft.until = max(anchor, LocalDay.key($0)) }),
                        in: LocalDay.date(anchor)...,
                        displayedComponents: .date
                    )
                }
            }

            Section {
                VStack(alignment: .leading, spacing: 4) {
                    Text(RepeatCopy.describe(rule, start: anchor)).font(.headline)
                    Text(next.isEmpty ? "It doesn't come up again." : "Next: \(next.map { Format.shortDate($0) }.joined(separator: " · "))")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                .padding(.vertical, 2)
                .animation(.default, value: rule)
            }
        }
        .navigationTitle("Custom")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .confirmationAction) {
                Button("Done", systemImage: "checkmark") { onSave(rule) }
                    .buttonStyle(.glassProminent)
            }
        }
    }
}

private struct DayToggle: View {
    let label: String
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(label)
                .font(.subheadline.weight(.semibold))
                .monospacedDigit()
                .frame(maxWidth: 40)
                .aspectRatio(1, contentMode: .fit)
                .foregroundStyle(selected ? .white : .primary)
                .background(selected ? Palette.accent : Color(.tertiarySystemFill), in: Circle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
        .sensoryFeedback(.selection, trigger: selected)
    }
}

/// The editor's working copy: every option keeps its value while you flip between frequencies.
private struct Draft: Equatable {
    enum MonthMode { case each, on }

    var freq: RepeatFreq
    var interval: Int
    var weekdays: [Int]
    var monthMode: MonthMode
    var monthDays: [Int]
    var ordinal: Repeat.Ordinal
    var until: String?

    init(_ value: Repeat?, anchor: String) {
        let r = (value ?? Repeat(freq: .weekly)).resolved(start: anchor)
        let day = DayKey.parts(anchor).day
        freq = r.freq
        interval = r.interval
        weekdays = r.weekdays ?? [DayKey.weekday(anchor)]
        monthMode = r.ordinal == nil ? .each : .on
        monthDays = r.monthDays ?? [day]
        ordinal = r.ordinal ?? Repeat.Ordinal(nth: min(Int((Double(day) / 7).rounded(.up)), 4), weekday: DayKey.weekday(anchor))
        until = r.until
    }

    var rule: Repeat {
        var rule = Repeat(freq: freq, interval: interval, until: until)
        if freq == .weekly { rule.weekdays = weekdays }
        if freq == .monthly {
            if monthMode == .on { rule.ordinal = ordinal } else { rule.monthDays = monthDays }
        }
        return rule
    }

    /// Toggle a value in a sorted list, but never empty it.
    static func toggle(_ list: [Int], _ value: Int) -> [Int] {
        if list.contains(value) { return list.count > 1 ? list.filter { $0 != value } : list }
        return (list + [value]).sorted()
    }
}

/// Day keys as dates on the device's calendar, for date pickers.
enum LocalDay {
    static func date(_ key: String) -> Date {
        let p = DayKey.parts(key)
        return Calendar.current.date(from: DateComponents(year: p.year, month: p.month, day: p.day, hour: 12)) ?? .now
    }

    static func key(_ date: Date) -> String {
        DayKey.string(from: date)
    }
}
