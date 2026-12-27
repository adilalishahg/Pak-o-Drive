/** Per-process circuit breaker. Never retries a side-effectful call. */
export class ProviderCircuit {
  private failures = 0;
  private openUntil = 0;
  private probe = false;
  constructor(private readonly threshold = 3, private readonly cooldownMs = 60000, private readonly now = Date.now) {}
  enter(): boolean {
    if (this.openUntil === 0) return true;
    if (this.now() < this.openUntil || this.probe) return false;
    this.probe = true;
    return true;
  }
  success() {
    this.failures = 0;
    this.openUntil = 0;
    this.probe = false;
  }
  failure() {
    this.failures += 1;
    if (this.probe || this.failures >= this.threshold) this.openUntil = this.now() + this.cooldownMs;
    this.probe = false;
  }
}
