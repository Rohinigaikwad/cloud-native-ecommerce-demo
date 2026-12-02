import { Component } from '@angular/core';
import { Routes } from '@angular/router';

/** Only used when the remote runs standalone (port 4201): checkout belongs to the Shell. */
@Component({
  template: `<p>Checkout is provided by the <strong>Shell</strong> application (http://localhost:4200).
    This remote is running standalone.</p>`,
})
class CheckoutStub {}

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'products' },
  { path: 'products', loadChildren: () => import('./products/products.routes').then((m) => m.PRODUCTS_ROUTES) },
  { path: 'checkout/:id', component: CheckoutStub },
];
