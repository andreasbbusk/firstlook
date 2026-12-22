import {
  formatForAria,
  formatForDisplay,
  type HotkeyChord,
  useHotkeys,
} from '@tanstack/react-hotkeys'

type Key = {
  hotkey: HotkeyChord
  callback: () => void
  /** While it is off, the browser gets the key. */
  isOff?: boolean
  /** Goes on for as long as someone holds the key. */
  isRepeating?: boolean
}

/** An open panel closes on Escape, and has fields and buttons of its own. */
const isPanelOpen = () => document.querySelector('[popover="auto"]:popover-open') !== null

/** Keys for the whole interface. TanStack Hotkeys knows which ones a field or button needs itself. */
export const useKeys = (keys: Key[]) =>
  useHotkeys(
    keys.map(({ hotkey, callback, isOff = false, isRepeating = false }) => ({
      hotkey,
      callback,
      options: { enabled: () => !isOff && !isPanelOpen(), requireReset: !isRepeating },
    })),
    // Escape in a field belongs to the field.
    { ignoreInputs: true },
  )

/** What a control does, for anyone who points at it, with the key that does the same. */
export const tip = (text: string, hotkey?: HotkeyChord) => ({
  'data-tip': text,
  'aria-description': text,
  // The sign for a space says less than the word.
  'data-key': hotkey && (hotkey === 'Space' ? 'Space' : formatForDisplay(hotkey)),
  'aria-keyshortcuts': hotkey && formatForAria(hotkey),
})
