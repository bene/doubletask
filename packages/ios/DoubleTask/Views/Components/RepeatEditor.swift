import SwiftUI

/// How a task repeats, all on one screen: pick how often, fine-tune it, done. The card on top says what the rule
/// means and shows the next days it lands on, so there's nothing to guess.
/// `anchor` is the day the repeat starts from; `from` is where "next" dates start (today, for older repeats).
struct RepeatEditor: View {
    let anchor: String
    let from: String?
    let value: Repeat?
    let title: String?
    let onSave: (Repeat?) -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var draft: Draft
    /// Off until a frequency is picked, for a task that doesn't repeat yet.
    @State private var isOn: Bool
    @State private var detent: PresentationDetent

    init(anchor: String, from: String? = nil, value: Repeat?, title: String? = nil, onSave: @escaping (Repeat?) -> Void) {
        self.anchor = anchor
        self.from = from
        self.value = value
        self.title = title
        self.onSave = onSave
        _draft = State(initialValue: Draft(value, anchor: anchor))
        _isOn = State(initialValue: value != nil)
        // Nothing to fine-tune yet: half a sheet is enough until a frequency is picked.
        _detent = State(initialValue: value == nil ? .medium : .large)
    }

    private var rule: Repeat? { isOn ? draft.rule : nil }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    RepeatSummary(rule: rule, anchor: anchor, from: from ?? anchor, title: title)
                    group("How often") { schedule }
                    if isOn {
                        group("Ends") { ends }
                            .transition(.opacity.combined(with: .move(edge: .bottom)))
                    }
                    if value != nil { stopButton }
                }
                .padding(.horizontal, 20)
                .padding(.top, 4)
                .padding(.bottom, 32)
            }
            .scrollBounceBehavior(.basedOnSize)
            .background(Palette.background)
            .navigationTitle("Repeat")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel", systemImage: "xmark") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done", systemImage: "checkmark") { save(rule) }
                        .buttonStyle(.glassProminent)
                }
            }
        }
        .presentationDetents([.medium, .large], selection: $detent)
        .presentationBackground(Palette.background)
        .tint(Palette.accent)
        .sensoryFeedback(.selection, trigger: rule)
    }

    // MARK: Sections

    @ViewBuilder private var schedule: some View {
        PillPicker(
            label: "How often",
            options: RepeatFreq.allCases.map { ($0, $0.label) },
            selection: Binding(
                get: { isOn ? draft.freq : nil },
                set: { freq in
                    guard let freq else { return }
                    draft.freq = freq
                    if !isOn {
                        isOn = true
                        detent = .large
                    }
                }
            )
        )

        if isOn {
            Group {
                Divider()
                IntervalStepper(interval: $draft.interval, unit: draft.freq.unit)
                switch draft.freq {
                case .daily:
                    EmptyView()
                case .weekly:
                    Divider()
                    weekly
                case .monthly:
                    Divider()
                    monthly
                case .yearly:
                    Divider()
                    HStack {
                        RowLabel("On")
                        Spacer()
                        Text(Format.dayOfYear(anchor)).foregroundStyle(.secondary)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            .transition(.opacity)
        }
    }

    private static let weekShortcuts: [(label: String, days: [Int])] = [
        ("Weekdays", [1, 2, 3, 4, 5]),
        ("Weekends", [0, 6]),
        ("Every day", [0, 1, 2, 3, 4, 5, 6]),
    ]

    private var weekly: some View {
        VStack(alignment: .leading, spacing: 12) {
            RowLabel("On")
            HStack(spacing: 6) {
                ForEach(RepeatCopy.week, id: \.self) { day in
                    DayToggle(label: String(RepeatCopy.weekdayNames[day].prefix(2)), selected: draft.weekdays.contains(day)) {
                        draft.weekdays = Draft.toggle(draft.weekdays, day)
                    }
                    .accessibilityLabel(RepeatCopy.weekdayNames[day])
                }
            }
            FlowLayout(spacing: 8) {
                ForEach(Self.weekShortcuts, id: \.label) { shortcut in
                    ShortcutChip(label: shortcut.label, selected: draft.weekdays == shortcut.days) {
                        draft.weekdays = shortcut.days
                    }
                }
            }
        }
    }

    private var monthly: some View {
        VStack(alignment: .leading, spacing: 12) {
            PillPicker(
                label: "Which days of the month",
                options: [(Draft.MonthMode.each, "On dates"), (.on, "On the…")],
                selection: Binding(get: { draft.monthMode }, set: { draft.monthMode = $0 ?? .each }),
                compact: true
            )

            if draft.monthMode == .each {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: 7), spacing: 6) {
                    ForEach(1...31, id: \.self) { day in
                        DayToggle(label: "\(day)", selected: draft.monthDays.contains(day)) {
                            draft.monthDays = Draft.toggle(draft.monthDays, day)
                        }
                        .accessibilityLabel(RepeatCopy.ordinalSuffix(day))
                    }
                }
                if draft.monthDays.contains(where: { $0 > 28 }) {
                    Footnote("In shorter months, days past the end land on the last day.")
                }
            } else {
                HStack(spacing: 6) {
                    ForEach([1, 2, 3, 4, 5, -1], id: \.self) { nth in
                        DayToggle(label: nth == -1 ? "Last" : RepeatCopy.ordinalSuffix(nth), selected: draft.ordinal.nth == nth) {
                            draft.ordinal.nth = nth
                        }
                        .accessibilityLabel(RepeatCopy.ordinalNames[nth]!.capitalized)
                    }
                }
                HStack(spacing: 6) {
                    ForEach(RepeatCopy.week, id: \.self) { day in
                        DayToggle(label: String(RepeatCopy.weekdayNames[day].prefix(2)), selected: draft.ordinal.weekday == day) {
                            draft.ordinal.weekday = day
                        }
                        .accessibilityLabel(RepeatCopy.weekdayNames[day])
                    }
                    DayToggle(label: "Day", selected: draft.ordinal.weekday == nil) {
                        draft.ordinal.weekday = nil
                    }
                    .accessibilityLabel("Day of the month")
                }
                if draft.ordinal.nth == 5, let weekday = draft.ordinal.weekday {
                    Footnote("Months without a fifth \(RepeatCopy.weekdayNames[weekday]) are skipped.")
                }
            }
        }
    }

    @ViewBuilder private var ends: some View {
        PillPicker(
            label: "Ends",
            options: [(false, "Never"), (true, "On a date")],
            selection: Binding(
                get: { draft.until != nil },
                set: { draft.until = $0 == true ? (draft.until ?? draft.defaultUntil(anchor: anchor)) : nil }
            ),
            compact: true
        )

        if let until = draft.until {
            DatePicker(
                selection: Binding(get: { LocalDay.date(until) }, set: { draft.until = max(anchor, LocalDay.key($0)) }),
                in: LocalDay.date(anchor)...,
                displayedComponents: .date
            ) {
                RowLabel("Last day")
            }
            .transition(.opacity)
        }
    }

    private var stopButton: some View {
        Button(role: .destructive) {
            save(nil)
        } label: {
            Text("Stop Repeating")
                .font(.body.weight(.semibold))
                .foregroundStyle(.red)
                .frame(maxWidth: .infinity, minHeight: 52)
                .background(Palette.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                .contentShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        }
        .buttonStyle(PressStyle())
    }

    private func group<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.secondary)
                .padding(.leading, 4)
                .accessibilityAddTraits(.isHeader)
            VStack(alignment: .leading, spacing: 14) {
                content()
            }
            .card()
        }
        .animation(.snappy, value: draft)
        .animation(.snappy, value: isOn)
    }

    private func save(_ rule: Repeat?) {
        dismiss()
        if !Repeat.same(rule, value, start: anchor) { onSave(rule) }
    }
}

// MARK: - Summary

/// The rule in words, and the next days it lands on.
private struct RepeatSummary: View {
    let rule: Repeat?
    let anchor: String
    let from: String
    let title: String?

    private static let shown = 5
    private let shape = RoundedRectangle(cornerRadius: 26, style: .continuous)

    var body: some View {
        let on = rule != nil
        let dates = rule?.upcoming(start: anchor, from: from, count: Self.shown) ?? []
        VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 14) {
                Image(systemName: "repeat")
                    .font(.headline)
                    .foregroundStyle(on ? Color.white : Color.secondary)
                    .frame(width: 44, height: 44)
                    .background(on ? Color.white.opacity(0.2) : Color(.tertiarySystemFill), in: Circle())
                    .symbolEffect(.rotate, value: rule)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    if let title, !title.isEmpty {
                        Text(title)
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(on ? Color.white.opacity(0.8) : Color.secondary)
                            .lineLimit(1)
                    }
                    Text(rule.map { RepeatCopy.describe($0, start: anchor) } ?? "Doesn't repeat")
                        .font(.brandTitle3)
                        .foregroundStyle(on ? Color.white : Color.primary)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .accessibilityElement(children: .combine)
            }

            if let rule {
                if dates.isEmpty {
                    Text("It doesn't come up again.")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(.white.opacity(0.85))
                } else {
                    tiles(dates, ends: rule.until != nil && dates.count < Self.shown)
                }
            } else {
                Text("Pick how often below, and it lands on your list by itself.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            ZStack {
                Palette.surface
                LinearGradient(colors: Palette.logoViolet, startPoint: .topLeading, endPoint: .bottomTrailing)
                    .opacity(on ? 1 : 0)
            }
            // An overlay, so the big mark doesn't make the card any taller than what's in it.
            .overlay(alignment: .topTrailing) {
                Image(systemName: "repeat")
                    .font(.system(size: 150, weight: .heavy))
                    .foregroundStyle(.white.opacity(on ? 0.08 : 0))
                    .rotationEffect(.degrees(-12))
                    .offset(x: 40, y: -36)
                    .accessibilityHidden(true)
            }
            .clipShape(shape)
            .shadow(color: on ? Palette.accent.opacity(0.35) : .black.opacity(0.05), radius: on ? 18 : 12, y: on ? 8 : 4)
        }
        .animation(.snappy, value: rule)
    }

    /// One tile per day, in a row of equal widths; a flag after the last one when the repeat ends.
    private func tiles(_ dates: [String], ends: Bool) -> some View {
        // Days a year or more apart need their year more than their weekday.
        let spansYears = DayKey.diff(dates.last!, dates.first!) > 300
        return HStack(spacing: 8) {
            ForEach(dates, id: \.self) { date in
                VStack(spacing: 0) {
                    Text((spansYears ? Format.month(date) : Format.weekday(date)).uppercased())
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(.white.opacity(0.75))
                    Text("\(DayKey.parts(date).day)")
                        .font(.brand(22, .extraBold, relativeTo: .title3))
                        .foregroundStyle(.white)
                    Text(spansYears ? String(DayKey.parts(date).year) : Format.month(date).uppercased())
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.white.opacity(0.75))
                }
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 9)
                .background(.white.opacity(0.16), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .transition(.scale(scale: 0.85).combined(with: .opacity))
            }
            if ends {
                VStack(spacing: 4) {
                    Image(systemName: "flag.checkered").font(.headline)
                    Text("END").font(.caption2.weight(.bold))
                }
                .foregroundStyle(.white.opacity(0.75))
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background {
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .strokeBorder(.white.opacity(0.35), style: StrokeStyle(lineWidth: 1.5, dash: [4, 3]))
                }
                .transition(.opacity)
            }
            // Keep the tiles the same width when there are fewer of them.
            ForEach(0..<max(0, Self.shown - dates.count - (ends ? 1 : 0)), id: \.self) { _ in
                Color.clear.frame(maxWidth: .infinity, maxHeight: 1)
            }
        }
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Next: \(dates.map(spansYears ? Format.fullDate : Format.longDate).joined(separator: ", "))\(ends ? ", then it ends" : "")")
    }
}

// MARK: - Controls

private struct RowLabel: View {
    let text: String
    init(_ text: String) { self.text = text }

    var body: some View {
        Text(text).font(.body.weight(.medium))
    }
}

private struct Footnote: View {
    let text: String
    init(_ text: String) { self.text = text }

    var body: some View {
        Text(text).font(.footnote).foregroundStyle(.secondary)
    }
}

/// Options in a capsule track with the chosen one filled, like a segmented control in the app's colors.
/// Nothing is filled while `selection` is nil.
private struct PillPicker<Value: Hashable>: View {
    let label: String
    let options: [(Value, String)]
    @Binding var selection: Value?
    var compact = false

    @Namespace private var namespace

    var body: some View {
        HStack(spacing: 2) {
            ForEach(options.indices, id: \.self) { i in
                let (value, text) = options[i]
                let selected = value == selection
                Button {
                    withAnimation(.snappy(duration: 0.3)) { selection = value }
                } label: {
                    Text(text)
                        .font((compact ? Font.subheadline : .body).weight(.semibold))
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                        .foregroundStyle(selected ? Color.white : Color.primary)
                        .padding(.horizontal, 6)
                        .frame(maxWidth: .infinity, minHeight: compact ? 34 : 42)
                        .background {
                            if selected {
                                Capsule()
                                    .fill(Palette.accent)
                                    .shadow(color: Palette.accent.opacity(0.3), radius: 6, y: 2)
                                    .matchedGeometryEffect(id: "selection", in: namespace)
                            }
                        }
                        .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(selected ? .isSelected : [])
            }
        }
        .padding(3)
        .background(Palette.surfaceSecondary, in: Capsule())
        // A named group, so each option keeps its own name.
        .accessibilityElement(children: .contain)
        .accessibilityLabel(label)
    }
}

/// "Every  − 2 weeks +", with auto-repeat when you hold a button.
private struct IntervalStepper: View {
    @Binding var interval: Int
    let unit: String

    private var text: String { interval == 1 ? unit : "\(interval) \(unit)s" }

    var body: some View {
        HStack(spacing: 12) {
            RowLabel("Every")
            Spacer(minLength: 0)
            HStack(spacing: 0) {
                step("minus", by: -1, enabled: interval > 1)
                Text(text)
                    .font(.body.weight(.semibold))
                    .monospacedDigit()
                    .lineLimit(1)
                    .contentTransition(.numericText(value: Double(interval)))
                    .frame(minWidth: 92)
                step("plus", by: 1, enabled: interval < Repeat.maxInterval)
            }
            .padding(3)
            .background(Palette.surfaceSecondary, in: Capsule())
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Every")
        .accessibilityValue(text)
        .accessibilityAdjustableAction { direction in
            switch direction {
            case .increment: change(1)
            case .decrement: change(-1)
            @unknown default: break
            }
        }
    }

    private func step(_ symbol: String, by delta: Int, enabled: Bool) -> some View {
        Button {
            change(delta)
        } label: {
            Image(systemName: symbol)
                .font(.subheadline.weight(.bold))
                .foregroundStyle(Palette.accent)
                .frame(width: 36, height: 36)
                .background(Palette.surface, in: Circle())
                .opacity(enabled ? 1 : 0.4)
        }
        .buttonStyle(PressStyle())
        .buttonRepeatBehavior(.enabled)
        .disabled(!enabled)
    }

    private func change(_ delta: Int) {
        withAnimation(.snappy) { interval = min(Repeat.maxInterval, max(1, interval + delta)) }
    }
}

/// A day (of the week or month) to switch on or off.
private struct DayToggle: View {
    let label: String
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(label)
                .font(.subheadline.weight(.semibold))
                .monospacedDigit()
                .lineLimit(1)
                .minimumScaleFactor(0.6)
                .foregroundStyle(selected ? Color.white : Color.primary)
                .frame(maxWidth: .infinity, minHeight: 40)
                .background(selected ? Palette.accent : Palette.surfaceSecondary, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .contentShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        }
        .buttonStyle(PressStyle())
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// A one-tap set of days, like "Weekdays".
private struct ShortcutChip: View {
    let label: String
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 4) {
                if selected { Image(systemName: "checkmark").font(.caption2.weight(.heavy)) }
                Text(label)
            }
            .font(.footnote.weight(.semibold))
            .lineLimit(1)
            .foregroundStyle(selected ? Palette.accent : Color.secondary)
            .padding(.horizontal, 12)
            .padding(.vertical, 7)
            .background(selected ? Palette.soft(.me) : Color.clear, in: Capsule())
            .overlay { Capsule().strokeBorder(selected ? Color.clear : Color(.separator), lineWidth: 1) }
            .contentShape(Capsule())
        }
        .buttonStyle(PressStyle())
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// Lays its views out left to right, starting a new row when one is full (at large text sizes, say).
private struct FlowLayout: Layout {
    var spacing: CGFloat = 8

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = rows(width: proposal.width ?? .infinity, subviews: subviews)
        return CGSize(width: rows.map(\.width).max() ?? 0, height: rows.last.map { $0.y + $0.height } ?? 0)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for row in rows(width: bounds.width, subviews: subviews) {
            var x = bounds.minX
            for i in row.items {
                let size = subviews[i].sizeThatFits(.unspecified)
                subviews[i].place(at: CGPoint(x: x, y: bounds.minY + row.y + (row.height - size.height) / 2), proposal: ProposedViewSize(size))
                x += size.width + spacing
            }
        }
    }

    private func rows(width: CGFloat, subviews: Subviews) -> [(items: [Int], y: CGFloat, width: CGFloat, height: CGFloat)] {
        var rows: [(items: [Int], y: CGFloat, width: CGFloat, height: CGFloat)] = []
        var items: [Int] = [], x: CGFloat = 0, y: CGFloat = 0, height: CGFloat = 0
        for (i, subview) in subviews.enumerated() {
            let size = subview.sizeThatFits(.unspecified)
            if !items.isEmpty && x + spacing + size.width > width {
                rows.append((items, y, x, height))
                y += height + spacing
                items = []
                x = 0
                height = 0
            }
            x += (items.isEmpty ? 0 : spacing) + size.width
            items.append(i)
            height = max(height, size.height)
        }
        if !items.isEmpty { rows.append((items, y, x, height)) }
        return rows
    }
}

/// Shrinks a little while pressed.
private struct PressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.94 : 1)
            .animation(.snappy(duration: 0.15), value: configuration.isPressed)
    }
}

// MARK: - Draft

/// The editor's working copy: every option keeps its value while you flip between frequencies.
private struct Draft: Equatable {
    enum MonthMode: Hashable { case each, on }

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

    /// Where "On a date" starts: far enough out to come up a few times.
    func defaultUntil(anchor: String) -> String {
        switch freq {
        case .daily, .weekly: DayKey.adding(30 * interval, to: anchor)
        case .monthly: DayKey.adding(182 * interval, to: anchor)
        case .yearly: DayKey.adding(365 * 3 * interval, to: anchor)
        }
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
