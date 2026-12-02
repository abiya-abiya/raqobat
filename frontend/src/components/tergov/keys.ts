/* Keyboard shortcuts on the workbench must stay out of the way while the inspector types. */

export function isTyping(target: EventTarget | null): boolean {
  if (!target || typeof (target as HTMLElement).tagName !== "string") return false;
  const el = target as HTMLElement;
  const tag = el.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || el.isContentEditable || el.getAttribute?.("contenteditable") === "true";
}
