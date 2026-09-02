// ============================================================
// PackageHealthEntity — Domain Entity representing package integrity and health score
// ============================================================

export type HealthStatus = 'healthy' | 'warning' | 'needs_attention' | 'critical';

export interface PackageHealthProps {
  packageId: string;
  healthStatus: HealthStatus;
  healthScore: number; // 0 to 100
  issues: string[];
  checkedAt: number;
}

export class PackageHealthEntity {
  public readonly packageId: string;
  public healthStatus: HealthStatus;
  public healthScore: number;
  public issues: string[];
  public checkedAt: number;

  constructor(props: PackageHealthProps) {
    this.packageId = props.packageId;
    this.healthStatus = props.healthStatus;
    this.healthScore = props.healthScore;
    this.issues = props.issues;
    this.checkedAt = props.checkedAt;
  }

  isHealthy(): boolean {
    return this.healthStatus === 'healthy' && this.healthScore >= 90;
  }

  hasCriticalIssues(): boolean {
    return this.healthStatus === 'critical' || this.healthScore < 50;
  }
}
