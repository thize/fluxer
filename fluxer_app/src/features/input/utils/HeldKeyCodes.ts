// SPDX-License-Identifier: AGPL-3.0-or-later

const heldCodes = new Set<string>();
const trackedEvents = new WeakSet<object>();

export const trackHeldKeyEvent = (event: unknown): void => {
	if (typeof KeyboardEvent === 'undefined' || !(event instanceof KeyboardEvent)) return;
	if (trackedEvents.has(event)) return;
	trackedEvents.add(event);
	if (!event.code) return;
	if (event.type === 'keydown') heldCodes.add(event.code);
	else if (event.type === 'keyup') heldCodes.delete(event.code);
};

export const heldKeyCodes = (): ReadonlySet<string> => heldCodes;

if (typeof window !== 'undefined') {
	window.addEventListener('keydown', trackHeldKeyEvent, true);
	window.addEventListener('keyup', trackHeldKeyEvent, true);
	window.addEventListener('blur', () => heldCodes.clear());
}
