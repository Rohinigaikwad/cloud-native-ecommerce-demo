import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { apiBaseUrl } from '../api-config';
import { Product } from './product.model';

/** Talks to the Product microservice through the API Gateway. */
@Injectable()
export class ProductApi {
  private readonly http = inject(HttpClient);

  getProducts(): Observable<Product[]> {
    return this.http.get<Product[]>(`${apiBaseUrl()}/api/products`);
  }

  getProduct(id: number): Observable<Product> {
    return this.http.get<Product>(`${apiBaseUrl()}/api/products/${id}`);
  }
}
