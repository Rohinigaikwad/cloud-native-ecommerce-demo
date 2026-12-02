import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ShopApi } from '../core/shop-api';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  template: `
    <section class="panel">
      <h1>Cloud-Native E-Commerce Demo</h1>
      <p>
        An Angular <strong>Shell</strong> hosts a separately built and deployed <strong>Products micro-frontend</strong>.
        All data comes from .NET <strong>microservices</strong> behind a <strong>YARP API Gateway</strong>,
        running in <strong>Docker</strong> and <strong>Kubernetes</strong>, built by <strong>GitHub Actions</strong>.
      </p>
      <p>
        API Gateway status:
        @switch (gateway()) {
          @case ('up') { <strong class="success" data-testid="gateway-status">● Healthy</strong> }
          @case ('down') { <strong class="error" data-testid="gateway-status">● Unreachable</strong> }
          @default { <span class="muted">checking…</span> }
        }
      </p>
      <a class="btn" routerLink="/products">Browse products →</a>
    </section>
  `,
})
export class Home {
  protected readonly gateway = signal<'checking' | 'up' | 'down'>('checking');

  constructor() {
    inject(ShopApi).gatewayHealth().subscribe({
      next: () => this.gateway.set('up'),
      error: () => this.gateway.set('down'),
    });
  }
}
