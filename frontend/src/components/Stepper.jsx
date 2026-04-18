export default function Stepper({ steps, current }) {
  return (
    <nav className="stepper" aria-label="Progress">
      {steps.map((label, i) => {
        const isDone = i < current
        const isActive = i === current
        const cls = isDone ? 'done' : isActive ? 'active' : ''
        return (
          <div key={i} className="stepper-step">
            <div className="stepper-item">
              <div
                className={`stepper-circle ${cls}`}
                aria-current={isActive ? 'step' : undefined}
                aria-label={`Step ${i + 1}: ${label}${isDone ? ' (completed)' : isActive ? ' (current)' : ''}`}
              >
                {isDone ? '✓' : i + 1}
              </div>
              <span className={`stepper-label ${cls}`}>{label}</span>
            </div>
            {i < steps.length - 1 && (
              <div className={`stepper-line ${isDone ? 'done' : isActive ? 'active' : ''}`} />
            )}
          </div>
        )
      })}
    </nav>
  )
}
