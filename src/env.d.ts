/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    unitSystem: 'metric' | 'imperial';
    isAuthenticated: boolean;
  }
}
