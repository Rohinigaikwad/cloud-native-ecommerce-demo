import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiBaseUrl } from './api-config';
import { CreateOrderRequest, Order, Product } from './models';

/** All calls go to the API Gateway, which routes them to the right microservice. */
@Injectable({ providedIn: 'root' })
export class ShopApi {
  private readonly http = inject(HttpClient);

  getProduct(id: number): Observable<Product> {
    return this.http.get<Product>(`${apiBaseUrl()}/api/products/${id}`);
  }

  createOrder(request: CreateOrderRequest): Observable<Order> {
    return this.http.post<Order>(`${apiBaseUrl()}/api/orders`, request);
  }

  getOrder(id: string): Observable<Order> {
    return this.http.get<Order>(`${apiBaseUrl()}/api/orders/${id}`);
  }

  getOrders(): Observable<Order[]> {
    return this.http.get<Order[]>(`${apiBaseUrl()}/api/orders`);
  }

  gatewayHealth(): Observable<string> {
    return this.http.get(`${apiBaseUrl()}/health`, { responseType: 'text' });
  }
}
