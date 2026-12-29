// SPDX-License-Identifier: AGPL-3.0-or-later

import {
	bindingFromCombo,
	GlobalShortcutMatcher,
	type HookKeyEvent,
	type ShortcutComboInput,
	ShortcutPressPolicy,
} from '@electron/main/GlobalShortcutMatcher';
import {describe, expect, it} from 'vitest';

const RAW_CODES = [
	'ControlLeft',
	'ControlRight',
	'AltLeft',
	'AltRight',
	'ShiftLeft',
	'ShiftRight',
	'MetaLeft',
	'MetaRight',
	'KeyK',
];

interface KeyFlags {
	ctrl?: boolean;
	alt?: boolean;
	shift?: boolean;
	meta?: boolean;
}

function key(type: 'keydown' | 'keyup', code: string, flags: KeyFlags = {}): HookKeyEvent {
	return {
		type,
		code,
		key: code,
		rawKeycode: RAW_CODES.indexOf(code) + 1,
		ctrlKey: flags.ctrl === true,
		altKey: flags.alt === true,
		shiftKey: flags.shift === true,
		metaKey: flags.meta === true,
	};
}

function bind(combo: ShortcutComboInput): GlobalShortcutMatcher {
	const binding = bindingFromCombo('s1', 'voice_push_to_talk', combo);
	if (!binding) throw new Error('bindingFromCombo returned null');
	const matcher = new GlobalShortcutMatcher();
	matcher.setBindings([binding]);
	return matcher;
}

function chordCombo(codes: Array<string>): ShortcutComboInput {
	return {key: '', codes, ctrl: false, alt: false, shift: false, meta: false};
}

describe('GlobalShortcutMatcher chords', () => {
	it('fires AltGr chord ControlLeft+AltRight once and releases when ControlLeft lifts', () => {
		const matcher = bind(chordCombo(['ControlLeft', 'AltRight']));
		const policy = ShortcutPressPolicy.PRESS_AND_RELEASE;

		expect(matcher.handleKey(key('keydown', 'ControlLeft', {ctrl: true}), policy)).toEqual([]);
		expect(matcher.handleKey(key('keydown', 'AltRight', {ctrl: true, alt: true}), policy)).toEqual([
			{sourceId: 's1', action: 'voice_push_to_talk', phase: 'press'},
		]);
		expect(matcher.handleKey(key('keyup', 'ControlLeft', {alt: true}), policy)).toEqual([
			{sourceId: 's1', action: 'voice_push_to_talk', phase: 'release'},
		]);
	});

	it('does not fire the chord while an extra modifier (ShiftLeft) is held', () => {
		const matcher = bind(chordCombo(['ControlLeft', 'AltRight']));
		const policy = ShortcutPressPolicy.PRESS_AND_RELEASE;

		expect(matcher.handleKey(key('keydown', 'ShiftLeft', {shift: true}), policy)).toEqual([]);
		expect(matcher.handleKey(key('keydown', 'ControlLeft', {ctrl: true, shift: true}), policy)).toEqual([]);
		expect(matcher.handleKey(key('keydown', 'AltRight', {ctrl: true, alt: true, shift: true}), policy)).toEqual([]);
	});

	it('fires ControlRight+KeyK and releases on KeyK up, but not with ControlLeft', () => {
		const policy = ShortcutPressPolicy.PRESS_AND_RELEASE;

		const right = bind(chordCombo(['ControlRight', 'KeyK']));
		expect(right.handleKey(key('keydown', 'ControlRight', {ctrl: true}), policy)).toEqual([]);
		expect(right.handleKey(key('keydown', 'KeyK', {ctrl: true}), policy)).toEqual([
			{sourceId: 's1', action: 'voice_push_to_talk', phase: 'press'},
		]);
		expect(right.handleKey(key('keyup', 'KeyK', {ctrl: true}), policy)).toEqual([
			{sourceId: 's1', action: 'voice_push_to_talk', phase: 'release'},
		]);

		const left = bind(chordCombo(['ControlRight', 'KeyK']));
		expect(left.handleKey(key('keydown', 'ControlLeft', {ctrl: true}), policy)).toEqual([]);
		expect(left.handleKey(key('keydown', 'KeyK', {ctrl: true}), policy)).toEqual([]);
	});

	it('keeps a held chord active when an extra modifier is pressed, and releases when a chord key lifts', () => {
		const matcher = bind(chordCombo(['ControlLeft', 'AltRight']));
		const policy = ShortcutPressPolicy.PRESS_AND_RELEASE;

		matcher.handleKey(key('keydown', 'ControlLeft', {ctrl: true}), policy);
		expect(matcher.handleKey(key('keydown', 'AltRight', {ctrl: true, alt: true}), policy)).toEqual([
			{sourceId: 's1', action: 'voice_push_to_talk', phase: 'press'},
		]);
		expect(matcher.handleKey(key('keydown', 'ShiftLeft', {ctrl: true, alt: true, shift: true}), policy)).toEqual([]);
		expect(matcher.handleKey(key('keyup', 'ShiftLeft', {ctrl: true, alt: true}), policy)).toEqual([]);
		expect(matcher.handleKey(key('keyup', 'ControlLeft', {alt: true}), policy)).toEqual([
			{sourceId: 's1', action: 'voice_push_to_talk', phase: 'release'},
		]);
	});

	it('still fires a combo without codes on a plain key press with ctrl', () => {
		const matcher = bind({key: 'k', code: 'KeyK', ctrl: true, alt: false, shift: false, meta: false});
		const policy = ShortcutPressPolicy.PRESS_AND_RELEASE;

		// A real hook event for a layout key carries the character ('K'), not the DOM code name.
		const event = {...key('keydown', 'KeyK', {ctrl: true}), key: 'K'};
		expect(matcher.handleKey(event, policy)).toEqual([{sourceId: 's1', action: 'voice_push_to_talk', phase: 'press'}]);
	});
});
