// SPDX-License-Identifier: AGPL-3.0-or-later

import type {TrayRuntimeStatePayload} from '@electron/common/Types';
import type {TrayIconAppearance} from '@electron/main/TrayIconImage';

export type TrayVoiceIndicator = 'connected' | 'speaking' | 'muted' | 'deafened';
export type TrayVoiceGlyphTone = 'light' | 'dark';

type TrayVoiceIndicatorState = Pick<
	TrayRuntimeStatePayload,
	'voiceConnected' | 'selfMute' | 'selfDeaf' | 'voiceMuted' | 'voiceDeafened' | 'voiceSpeaking'
>;
type Rgb = Readonly<[number, number, number]>;
type Shape = (x: number, y: number) => number;

interface TrayVoiceLayer {
	shape: Shape;
	color: Rgb | null;
}

const DESIGN_GRID = 24;
const SUBSAMPLES = 4;
const STROKE = 1.25;
const SLASH_HALF_WIDTH = 1.4;
const SLASH_GAP = 1.1;
const CONNECTED_RING: Rgb = [0x14, 0x52, 0x32];
const CONNECTED_FILL: Rgb = [0x1f, 0x7a, 0x47];
const SPEAKING_RING: Rgb = [0x23, 0xa5, 0x5a];
const SPEAKING_FILL: Rgb = [0x3f, 0xd2, 0x7f];
const SLASH_COLOR: Rgb = [0xf2, 0x3f, 0x43];
const GLYPH_COLORS: Readonly<Record<TrayVoiceGlyphTone, Rgb>> = {
	light: [0xf2, 0xf3, 0xf5],
	dark: [0x2b, 0x2d, 0x31],
};

export function resolveTrayVoiceIndicator(state: TrayVoiceIndicatorState): TrayVoiceIndicator | null {
	// The renderer payload is not validated, so only a literal true counts.
	if (state.voiceConnected !== true) return null;
	if (state.voiceDeafened === true || state.selfDeaf === true) return 'deafened';
	if (state.voiceMuted === true || state.selfMute === true) return 'muted';
	return state.voiceSpeaking === true ? 'speaking' : 'connected';
}

export function resolveTrayVoiceGlyphTone(options: {
	appearance: TrayIconAppearance;
	darkSurface: boolean;
}): TrayVoiceGlyphTone {
	if (options.appearance === 'white') return 'light';
	if (options.appearance === 'black') return 'dark';
	return options.darkSurface ? 'light' : 'dark';
}

function circle(cx: number, cy: number, radius: number): Shape {
	return (x, y) => Math.hypot(x - cx, y - cy) - radius;
}

function segment(ax: number, ay: number, bx: number, by: number, halfWidth: number): Shape {
	const dx = bx - ax;
	const dy = by - ay;
	const lengthSquared = dx * dx + dy * dy;
	return (x, y) => {
		const t = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / lengthSquared));
		return Math.hypot(x - (ax + t * dx), y - (ay + t * dy)) - halfWidth;
	};
}

function roundedRect(cx: number, cy: number, halfWidth: number, halfHeight: number, radius: number): Shape {
	return (x, y) => {
		const qx = Math.abs(x - cx) - halfWidth + radius;
		const qy = Math.abs(y - cy) - halfHeight + radius;
		return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
	};
}

function halfRing(cx: number, cy: number, radius: number, halfWidth: number, side: 'top' | 'bottom'): Shape {
	return (x, y) => {
		const dy = y - cy;
		if (side === 'bottom' ? dy >= 0 : dy <= 0) {
			return Math.abs(Math.hypot(x - cx, dy) - radius) - halfWidth;
		}
		return Math.min(Math.hypot(x - cx + radius, dy), Math.hypot(x - cx - radius, dy)) - halfWidth;
	};
}

function union(...shapes: Array<Shape>): Shape {
	return (x, y) => {
		let distance = Number.POSITIVE_INFINITY;
		for (const shape of shapes) {
			distance = Math.min(distance, shape(x, y));
		}
		return distance;
	};
}

const MICROPHONE = union(
	roundedRect(12, 8.5, 3.25, 5.5, 3.25),
	halfRing(12, 10.5, 6.25, STROKE, 'bottom'),
	segment(12, 16.75, 12, 20.5, STROKE),
	segment(8.5, 20.5, 15.5, 20.5, STROKE),
);
const HEADPHONES = union(
	halfRing(12, 13, 8, STROKE, 'top'),
	roundedRect(5.5, 16.75, 2.5, 3.75, 1.5),
	roundedRect(18.5, 16.75, 2.5, 3.75, 1.5),
);
const SLASH = segment(3.5, 3.5, 20.5, 20.5, SLASH_HALF_WIDTH);
const SLASH_CUT = segment(3.5, 3.5, 20.5, 20.5, SLASH_HALF_WIDTH + SLASH_GAP);

function buildTrayVoiceLayers(indicator: TrayVoiceIndicator, tone: TrayVoiceGlyphTone): Array<TrayVoiceLayer> {
	if (indicator === 'connected' || indicator === 'speaking') {
		const speaking = indicator === 'speaking';
		return [
			{shape: circle(12, 12, 9.5), color: speaking ? SPEAKING_RING : CONNECTED_RING},
			{shape: circle(12, 12, 8), color: speaking ? SPEAKING_FILL : CONNECTED_FILL},
		];
	}
	return [
		{shape: indicator === 'muted' ? MICROPHONE : HEADPHONES, color: GLYPH_COLORS[tone]},
		{shape: SLASH_CUT, color: null},
		{shape: SLASH, color: SLASH_COLOR},
	];
}

/** Returns premultiplied BGRA pixels, the layout nativeImage bitmaps use. */
export function renderTrayVoiceBitmap(indicator: TrayVoiceIndicator, tone: TrayVoiceGlyphTone, size: number): Buffer {
	if (!Number.isInteger(size) || size <= 0) {
		throw new RangeError(`Tray voice icon size must be a positive integer, got ${size}`);
	}
	const layers = buildTrayVoiceLayers(indicator, tone);
	const bitmap = Buffer.alloc(size * size * 4);
	const unitsPerPixel = DESIGN_GRID / size;
	const sampleCount = SUBSAMPLES * SUBSAMPLES;
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			let red = 0;
			let green = 0;
			let blue = 0;
			let alpha = 0;
			for (const layer of layers) {
				let hits = 0;
				for (let sy = 0; sy < SUBSAMPLES; sy++) {
					const unitY = (y + (sy + 0.5) / SUBSAMPLES) * unitsPerPixel;
					for (let sx = 0; sx < SUBSAMPLES; sx++) {
						const unitX = (x + (sx + 0.5) / SUBSAMPLES) * unitsPerPixel;
						if (layer.shape(unitX, unitY) <= 0) hits++;
					}
				}
				if (hits === 0) continue;
				const cover = hits / sampleCount;
				const keep = 1 - cover;
				red *= keep;
				green *= keep;
				blue *= keep;
				alpha *= keep;
				if (layer.color === null) continue;
				red += layer.color[0] * cover;
				green += layer.color[1] * cover;
				blue += layer.color[2] * cover;
				alpha += 255 * cover;
			}
			const offset = (y * size + x) * 4;
			bitmap[offset] = Math.round(blue);
			bitmap[offset + 1] = Math.round(green);
			bitmap[offset + 2] = Math.round(red);
			bitmap[offset + 3] = Math.round(alpha);
		}
	}
	return bitmap;
}
