import { AppIcon } from "./AppIcons";
export function Wave() {
  return (
    <svg
      className="wave"
      viewBox="0 0 200 160"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {Array.from({ length: 29 }, (_, i) => (
        <path
          key={i}
          d={`M-5 ${170 + i * 3} Q70 ${50 + i * 4} 115 ${95 + i * 3} T210 ${i * 6}`}
          fill="none"
          stroke="#ffffff42"
          strokeWidth=".8"
        />
      ))}
    </svg>
  );
}
export function Brand() {
  return (
    <div className="logo">
      <span className="mark">
        <AppIcon name="book" />
      </span>
      Digital Khata
    </div>
  );
}
export function Icon({ name }) {
  return <AppIcon name={name === "login" ? "arrowUpRight" : "plus"} />;
}
export function AuthShell({ children }) {
  return (
    <div className="auth">
      <section className="hero">
        <Brand />
        <h1>
          Every entry.
          <br />
          One clear
          <br />
          balance.
        </h1>
        <Wave />
      </section>
      <section className="formPanel">
        <div className="small">
          <Brand />
        </div>
        {children}
      </section>
    </div>
  );
}
export function AuthHeader({ title, subtitle }) {
  return (
    <div>
      <h1>{title}</h1>
      <p>{subtitle}</p>
    </div>
  );
}
export function AuthAlert({ children, type = "error" }) {
  return (
    <div className={type} role={type === "success" ? "status" : "alert"}>
      {children}
    </div>
  );
}
export function AuthField({ icon, label, visible, onToggle, ...props }) {
  return (
    <div className="auth-field">
      <label htmlFor={props.id}>{label}</label>
      <div className="auth-input-wrap">
        <input
          {...props}
          type={visible ? "text" : props.type}
          style={{ paddingLeft: 14, paddingRight: onToggle ? 65 : 14 }}
        />
        {onToggle && (
          <button
            type="button"
            className="bare reveal"
            aria-label={(visible ? "Hide " : "Show ") + label}
            onClick={onToggle}
          >
            {visible ? "Hide" : "Show"}
          </button>
        )}
      </div>
    </div>
  );
}
