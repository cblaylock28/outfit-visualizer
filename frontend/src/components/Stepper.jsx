export default function Stepper({ steps, current, onStepClick }) {
  return (
    <nav className="stepper" aria-label="Progress">
      {steps.map((label, i) => {
        const isDone = i < current
        const isActive = i === current
        const cls = isDone ? 'done' : isActive ? 'active' : ''
        const canNavigate = typeof onStepClick === 'function' && isDone

        const circleProps = {
          className: `stepper-circle ${cls} ${canNavigate ? 'clickable' : ''}`.trim(),
          'aria-current': isActive ? 'step' : undefined,
          'aria-label': `Step ${i + 1}: ${label}${isDone ? ' (completed, click to revisit)' : isActive ? ' (current)' : ''}`,
        }

        return (
          <div key={i} className="stepper-step">
            <div className="stepper-item">
              {canNavigate ? (
                <button
                  type="button"
                  onClick={() => onStepClick(i)}
                  {...circleProps}
                >
                  {isDone ? '✓' : i + 1}
                </button>
              ) : (
                <div {...circleProps}>{isDone ? '✓' : i + 1}</div>
              )}
              {canNavigate ? (
                <button
                  type="button"
                  className={`stepper-label ${cls} clickable`}
                  onClick={() => onStepClick(i)}
                >
                  {label}
                </button>
              ) : (
                <span className={`stepper-label ${cls}`}>{label}</span>
              )}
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
