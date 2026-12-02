import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { Order } from '../core/models';
import { ShopApi } from '../core/shop-api';

@Component({
  selector: 'app-orders',
  imports: [CurrencyPipe, DatePipe],
  template: `
    <section class="panel">
      <h2>Orders</h2>
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      } @else if (orders().length === 0) {
        <p class="muted">No orders yet.</p>
      } @else {
        <table>
          <tr><th>Order</th><th>Customer</th><th>Product</th><th>Qty</th><th>Total</th><th>Placed</th></tr>
          @for (o of orders(); track o.id) {
            <tr>
              <td>{{ o.id }}</td><td>{{ o.customerName }}</td><td>{{ o.productName }}</td>
              <td>{{ o.quantity }}</td><td>{{ o.total | currency: 'EUR' }}</td><td>{{ o.createdAt | date: 'short' }}</td>
            </tr>
          }
        </table>
      }
    </section>
  `,
})
export class Orders {
  protected readonly orders = signal<Order[]>([]);
  protected readonly error = signal<string | null>(null);

  constructor() {
    inject(ShopApi).getOrders().subscribe({
      next: (orders) => this.orders.set(orders),
      error: () => this.error.set('Orders could not be loaded.'),
    });
  }
}
