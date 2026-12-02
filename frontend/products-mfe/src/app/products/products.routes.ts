import { provideHttpClient } from '@angular/common/http';
import { Routes } from '@angular/router';
import { ProductApi } from './product-api';
import { ProductDetail } from './product-detail';
import { ProductList } from './product-list';

/**
 * Exposed to the Shell via Native Federation (see federation.config.mjs).
 * The route-level providers make the remote self-contained: it brings its own
 * HttpClient and API service and does not depend on what the host provides.
 */
export const PRODUCTS_ROUTES: Routes = [
  {
    path: '',
    providers: [provideHttpClient(), ProductApi],
    children: [
      { path: '', component: ProductList, title: 'Products' },
      { path: ':id', component: ProductDetail, title: 'Product details' },
    ],
  },
];
