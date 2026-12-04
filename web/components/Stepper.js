import Icon from "./Icons";

const STEPS = ["Pick a task", "Add your course info", "Copy or download"];

export default function Stepper({ current }) {
  return (
    <ol className="no-print flex flex-wrap gap-2 sm:gap-4" aria-label="Progress">
      {STEPS.map((label, index) => {
        const number = index + 1;
        const done = number < current;
        const active = number === current;
        return (
          <li
            key={label}
            aria-current={active ? "step" : undefined}
            className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold sm:text-base ${
              active ? "bg-navy text-white" : done ? "bg-ok-soft text-ok" : "bg-white text-muted ring-1 ring-line"
            }`}
          >
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full ${
                active ? "bg-white text-navy" : done ? "bg-ok text-white" : "bg-navy-soft text-navy"
              }`}
              aria-hidden="true"
            >
              {done ? <Icon name="check" className="h-4 w-4" /> : number}
            </span>
            <span>
              <span className="sr-only">Step {number}: </span>
              {label}
              {done ? <span className="sr-only"> (done)</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
