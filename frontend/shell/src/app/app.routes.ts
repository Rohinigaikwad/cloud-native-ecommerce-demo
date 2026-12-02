import { Routes } from '@angular/router';
import { loadRemoteModule } from '@angular-architects/native-federation';
import { Checkout } from './pages/checkout';
import { Confirmation } from './pages/confirmation';
import { Home } from './pages/home';
import { Orders } from './pages/orders';
import { RemoteUnavailable } from './pages/remote-unavailable';

export const routes: Routes = [
  { path: '', component: Home, title: 'Cloud-Native Shop' },
  {
    // Micro-frontend: these routes are NOT part of the Shell bundle. They are downloaded
    // at runtime from the Products remote (see public/federation.manifest.json).
    path: 'products',
    loadChildren: () =>
      loadRemoteModule('products-mfe', './routes')
        .then((m) => m.PRODUCTS_ROUTES)
        .catch((err) => {
          console.error('Products micro-frontend could not be loaded', err);
          return [{ path: '**', component: RemoteUnavailable }];
        }),
  },
  { path: 'checkout/:id', component: Checkout, title: 'Checkout' },
  { path: 'confirmation/:orderId', component: Confirmation, title: 'Order confirmed' },
  { path: 'orders', component: Orders, title: 'Orders' },
  { path: '**', redirectTo: '' },
];
