import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/** Standalone host for the remote, used for independent development and testing. */
@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  template: `
    <header class="standalone-header">Products MFE · standalone mode (port 4201)</header>
    <main><router-outlet /></main>
  `,
  styles: `
    .standalone-header { background: #7c3aed; color: #fff; padding: 0.75rem 1.5rem; font-weight: 600; }
    main { padding: 1.5rem; max-width: 1100px; margin: 0 auto; }
  `,
})
export class App {}
