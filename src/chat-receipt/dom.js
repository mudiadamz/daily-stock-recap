// Small helpers for the page. Text always goes in as text, never as HTML.

export const byId = (id) => document.getElementById(id);

export function element(tag, properties = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(properties)) {
    if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else if (name in node && !name.includes("-")) node[name] = value;
    else node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

export const button = (text, onclick, className = "button") => element("button", { type: "button", className, textContent: text, onclick });

/** Change a field without disturbing the person who is typing in it. */
export function setValue(input, value) {
  if (document.activeElement !== input && input.value !== value) input.value = value;
}

/** A question with one-tap answers. */
export function showQuestion(box, { text, options = [], onpick }) {
  const signature = JSON.stringify([text, options]);
  box.hidden = !text;
  if (box.dataset.signature === signature) return; // keep the focus on a button that is still there
  box.dataset.signature = signature;
  box.replaceChildren(
    element("p", { textContent: text ?? "" }),
    element("div", { className: "choices" }, ...options.map(({ label, value }) => button(label, () => onpick(value), "choice"))),
  );
}

/** Copy a text, also where the page may not use the clipboard directly. Says whether it worked. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyOldWay(text);
  }
}

function copyOldWay(text) {
  const area = element("textarea", { value: text, className: "offscreen", readOnly: true });
  document.body.append(area);
  area.select();
  const isCopied = document.execCommand("copy");
  area.remove();
  return isCopied;
}

/** localStorage, or null where the phone does not allow it. */
export function openStorage() {
  try {
    const storage = window.localStorage;
    storage.getItem("test");
    return storage;
  } catch {
    return null;
  }
}
