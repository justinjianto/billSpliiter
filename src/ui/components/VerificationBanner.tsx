import type { ValidationReport } from '../../domain/types';

interface VerificationBannerProps {
  report: ValidationReport;
}

export function VerificationBanner({ report }: VerificationBannerProps) {
  const actionableIssues = report.issues.filter(
    (issue) => issue.severity === 'error' || issue.severity === 'warning',
  );

  if (actionableIssues.length === 0) {
    return null;
  }

  return (
    <div className="verification-stack" role="status" aria-live="polite">
      {actionableIssues.map((issue) => (
        <div
          key={issue.code}
          className={`banner banner-${issue.severity}`}
        >
          <span className="banner-icon" aria-hidden="true">
            {issue.severity === 'error' ? '!' : '⚠'}
          </span>
          <span>{issue.message}</span>
        </div>
      ))}
    </div>
  );
}
