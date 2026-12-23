// One question on the page: a sentence, answers to tap, and sometimes a number to fill in.
import { button, element } from "./chat-receipt/dom.js";
import { readPrice, readQuantity } from "./chat-receipt/format.js";

const readNumber = (kind, text) => {
  if (kind === "price") return readPrice(text).value;
  return /^\s*0+\s*$/.test(text) ? 0 : readQuantity(text);
};

/** @param {(action: object) => void} onanswer */
export function createQuestionView(question, onanswer) {
  const node = element("li", {}, element("p", { className: "question-text", textContent: question.text }));
  if (question.options.length > 0) {
    node.append(element("div", { className: "choices" },
      ...question.options.map(({ label, action }) => button(label, () => onanswer(action), "choice"))));
  }
  if (question.field) node.append(createField(question, onanswer));
  return node;
}

function createField({ id, field }, onanswer) {
  const inputId = `fill-${id}`;
  const input = element("input", {
    id: inputId, type: "text", inputMode: field.kind === "price" ? "numeric" : "decimal", maxLength: 12, autocomplete: "off", enterKeyHint: "done",
  });
  const submit = () => {
    const value = readNumber(field.kind, input.value);
    input.classList.toggle("is-wrong", value === null);
    if (value === null) input.focus();
    else onanswer(field.toAction(value));
  };
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    submit();
  });
  return element("div", { className: "fill" }, element("label", { htmlFor: inputId, textContent: field.label }), input, button("Pakai", submit));
}

/** What makes a question another question. As long as it is the same, its node stays, with what is typed in it. */
export const questionSignature = ({ id, text, options, field }) => JSON.stringify([id, text, options, field?.label]);
