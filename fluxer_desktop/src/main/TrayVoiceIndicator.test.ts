// SPDX-License-Identifier: AGPL-3.0-or-later

import {
	renderTrayVoiceBitmap,
	resolveTrayVoiceGlyphTone,
	resolveTrayVoiceIndicator,
} from '@electron/main/TrayVoiceIndicator';
import {describe, expect, it} from 'vitest';

const DISCONNECTED = {
	voiceConnected: false,
	selfMute: false,
	selfDeaf: false,
	voiceMuted: false,
	voiceDeafened: false,
	voiceSpeaking: false,
};

function pixel(bitmap: Buffer, size: number, x: number, y: number): Array<number> {
	const offset = (y * size + x) * 4;
	return [bitmap[offset + 2], bitmap[offset + 1], bitmap[offset], bitmap[offset + 3]];
}

describe('resolveTrayVoiceIndicator', () => {
	it('keeps the normal icon outside a voice channel', () => {
		expect(resolveTrayVoiceIndicator({...DISCONNECTED, selfMute: true, voiceSpeaking: true})).toBeNull();
	});

	it('shows the connected and speaking states', () => {
		const connected = {...DISCONNECTED, voiceConnected: true};
		expect(resolveTrayVoiceIndicator(connected)).toBe('connected');
		expect(resolveTrayVoiceIndicator({...connected, voiceSpeaking: true})).toBe('speaking');
	});

	it('ranks deafened over muted over speaking', () => {
		const speaking = {...DISCONNECTED, voiceConnected: true, voiceSpeaking: true};
		expect(resolveTrayVoiceIndicator({...speaking, voiceMuted: true})).toBe('muted');
		expect(resolveTrayVoiceIndicator({...speaking, voiceMuted: true, voiceDeafened: true})).toBe('deafened');
	});

	it('falls back to the self flags when the renderer omits the effective ones', () => {
		const connected = {...DISCONNECTED, voiceConnected: true};
		expect(resolveTrayVoiceIndicator({...connected, selfMute: true})).toBe('muted');
		expect(resolveTrayVoiceIndicator({...connected, selfDeaf: true})).toBe('deafened');
	});
});

describe('resolveTrayVoiceGlyphTone', () => {
	it('follows a forced monochrome tone', () => {
		expect(resolveTrayVoiceGlyphTone({appearance: 'white', darkSurface: false})).toBe('light');
		expect(resolveTrayVoiceGlyphTone({appearance: 'black', darkSurface: true})).toBe('dark');
	});

	it('follows the system surface otherwise', () => {
		expect(resolveTrayVoiceGlyphTone({appearance: 'colored', darkSurface: true})).toBe('light');
		expect(resolveTrayVoiceGlyphTone({appearance: 'template', darkSurface: false})).toBe('dark');
	});
});

describe('renderTrayVoiceBitmap', () => {
	it('draws a brighter circle while speaking and leaves the corners clear', () => {
		const connected = renderTrayVoiceBitmap('connected', 'light', 16);
		const speaking = renderTrayVoiceBitmap('speaking', 'light', 16);
		expect(pixel(connected, 16, 8, 8)).toEqual([0x1f, 0x7a, 0x47, 255]);
		expect(pixel(speaking, 16, 8, 8)).toEqual([0x3f, 0xd2, 0x7f, 255]);
		expect(pixel(connected, 16, 0, 0)[3]).toBe(0);
	});

	it('crosses the muted and deafened glyphs with a red slash', () => {
		for (const indicator of ['muted', 'deafened'] as const) {
			expect(pixel(renderTrayVoiceBitmap(indicator, 'light', 24), 24, 6, 6)).toEqual([0xf2, 0x3f, 0x43, 255]);
		}
	});

	it('paints the glyph in the requested tone', () => {
		expect(pixel(renderTrayVoiceBitmap('muted', 'light', 24), 24, 14, 6)).toEqual([0xf2, 0xf3, 0xf5, 255]);
		expect(pixel(renderTrayVoiceBitmap('muted', 'dark', 24), 24, 14, 6)).toEqual([0x2b, 0x2d, 0x31, 255]);
	});

	it('rejects sizes that are not positive integers', () => {
		expect(() => renderTrayVoiceBitmap('muted', 'light', 0)).toThrow(RangeError);
		expect(() => renderTrayVoiceBitmap('muted', 'light', 16.5)).toThrow(RangeError);
	});
});
