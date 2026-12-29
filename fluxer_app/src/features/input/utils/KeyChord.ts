// SPDX-License-Identifier: AGPL-3.0-or-later

import type {KeyCombo} from '@app/features/input/state/InputKeybind';

export const MAX_CHORD_CODES = 6;

export type ChordModifierFamily = 'ctrl' | 'shift' | 'alt' | 'meta';

const MODIFIER_CODE_FAMILY: ReadonlyMap<string, ChordModifierFamily> = new Map([
	['ControlLeft', 'ctrl'],
	['ControlRight', 'ctrl'],
	['ShiftLeft', 'shift'],
	['ShiftRight', 'shift'],
	['AltLeft', 'alt'],
	['AltRight', 'alt'],
	['MetaLeft', 'meta'],
	['MetaRight', 'meta'],
]);
const MODIFIER_CODE_DISPLAY_ORDER: ReadonlyArray<string> = [
	'ControlLeft',
	'ControlRight',
	'ShiftLeft',
	'ShiftRight',
	'AltLeft',
	'AltRight',
	'MetaLeft',
	'MetaRight',
];
const MODIFIER_FAMILY_KEY: Readonly<Record<ChordModifierFamily, string>> = {
	ctrl: 'Control',
	shift: 'Shift',
	alt: 'Alt',
	meta: 'Meta',
};
const CODE_DISPLAY_KEY: Readonly<Record<string, string>> = {
	Space: ' ',
	Minus: '-',
	Equal: '=',
	Comma: ',',
	Period: '.',
	Semicolon: ';',
	Quote: "'",
	Slash: '/',
	Backslash: '\\',
	BracketLeft: '[',
	BracketRight: ']',
	Backquote: '`',
};

export const chordModifierFamily = (code: string): ChordModifierFamily | null => MODIFIER_CODE_FAMILY.get(code) ?? null;

export const isChordModifierCode = (code: string): boolean => MODIFIER_CODE_FAMILY.has(code);

export const isRightSideModifierCode = (code: string): boolean => isChordModifierCode(code) && code.endsWith('Right');

export const comboChordCodes = (combo: Pick<KeyCombo, 'codes'> | null | undefined): ReadonlyArray<string> | null => {
	const codes = combo?.codes;
	return codes && codes.length > 0 ? codes : null;
};

export const chordCodesEqual = (
	a: ReadonlyArray<string> | null | undefined,
	b: ReadonlyArray<string> | null | undefined,
): boolean => {
	const left = a ?? [];
	const right = b ?? [];
	return left.length === right.length && left.every((code) => right.includes(code));
};

export const chordSignature = (codes: ReadonlyArray<string>): string => [...codes].sort().join('+');

export const sortChordCodesForDisplay = (codes: ReadonlyArray<string>): Array<string> => [
	...MODIFIER_CODE_DISPLAY_ORDER.filter((code) => codes.includes(code)),
	...codes.filter((code) => !isChordModifierCode(code)),
];

export const displayKeyForChordCode = (code: string): string => {
	const letter = /^Key([A-Z])$/.exec(code);
	if (letter) return letter[1] ?? code;
	const digit = /^Digit([0-9])$/.exec(code);
	if (digit) return digit[1] ?? code;
	return CODE_DISPLAY_KEY[code] ?? code;
};

export const chordIsHeld = (codes: ReadonlyArray<string>, held: ReadonlySet<string>): boolean =>
	codes.every((code) => held.has(code));

export const chordIsSatisfied = (codes: ReadonlyArray<string>, held: ReadonlySet<string>): boolean => {
	if (!chordIsHeld(codes, held)) return false;
	for (const code of held) {
		if (isChordModifierCode(code) && !codes.includes(code)) return false;
	}
	return true;
};

export const buildChordCombo = (
	codes: ReadonlyArray<string>,
	keyByCode: ReadonlyMap<string, string>,
	isMac: boolean,
): KeyCombo => {
	const families = new Set<ChordModifierFamily>();
	for (const code of codes) {
		const family = chordModifierFamily(code);
		if (family) families.add(family);
	}
	const primaryCode = [...codes].reverse().find((code) => !isChordModifierCode(code)) ?? null;
	const lastCode = codes[codes.length - 1] ?? '';
	const combo: KeyCombo = {
		key:
			primaryCode !== null
				? (keyByCode.get(primaryCode) ?? displayKeyForChordCode(primaryCode))
				: MODIFIER_FAMILY_KEY[chordModifierFamily(lastCode) ?? 'ctrl'],
		code: primaryCode ?? lastCode,
		codes: [...codes],
	};
	if (isMac) {
		if (families.has('meta')) combo.ctrlOrMeta = true;
		if (families.has('ctrl')) combo.ctrl = true;
	} else {
		if (families.has('ctrl')) combo.ctrlOrMeta = true;
		if (families.has('meta')) combo.meta = true;
	}
	if (families.has('alt')) combo.alt = true;
	if (families.has('shift')) combo.shift = true;
	if (primaryCode === null) combo.modifierOnly = true;
	return combo;
};
