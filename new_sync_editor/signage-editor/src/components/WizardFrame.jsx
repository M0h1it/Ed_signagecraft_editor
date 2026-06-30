// src/components/WizardFrame.jsx
// Shared wizard chrome used by every editor setup step so they exactly match
// the Stitch designs: a top bar (brand · progress dots + "STEP NN — NAME" · ✕)
// and a bottom action bar (Back · status · Continue).
const MI = ({ name, size = 18, style }) => (
  <span className="material-symbols-outlined" style={{ fontSize: size, ...style }}>{name}</span>
);

export default function WizardFrame({
  step, total = 5, name, title, subtitle, titleAlign = "center",
  onExit, onBack, backLabel = "Back",
  onContinue, canContinue = true, continueLabel = "Continue",
  status, children,
}) {
  return (
    <div className="wiz">
      <header className="wiz-top">
        <div className="wiz-brand">SignageCraft</div>
        <div className="wiz-progress">
          <div className="wiz-dots">
            {Array.from({ length: total }).map((_, i) => (
              <span key={i} className={`wiz-dot ${i === step - 1 ? "active" : ""} ${i < step - 1 ? "done" : ""}`} />
            ))}
          </div>
          {name && <span className="wiz-stepname">STEP {String(step).padStart(2, "0")} — {name}</span>}
        </div>
        <button className="wiz-x" onClick={onExit} title="Close">
          <MI name="close" size={22} />
        </button>
      </header>

      <main className="wiz-body">
        <div className="wiz-content">
          {(title || subtitle) && (
            <div className="wiz-head" style={{ textAlign: titleAlign }}>
              {title && <h1 className="wiz-title">{title}</h1>}
              {subtitle && <p className="wiz-sub">{subtitle}</p>}
            </div>
          )}
          {children}
        </div>
      </main>

      <footer className="wiz-bottom">
        <div className="wiz-bottom-inner">
          <div className="wiz-bottom-l">
            {onBack && (
              <button className="wiz-back" onClick={onBack}>
                <MI name="arrow_back" /> {backLabel}
              </button>
            )}
          </div>
          <div className="wiz-bottom-c">{status && <span className="wiz-status">{status}</span>}</div>
          <div className="wiz-bottom-r">
            {onContinue && (
              <button className="wiz-next" disabled={!canContinue} onClick={onContinue}>
                {continueLabel} <MI name="arrow_forward" />
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
