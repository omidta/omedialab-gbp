// Lets TSX use Google's Places UI Kit custom elements.
import type { DetailedHTMLProps, HTMLAttributes } from 'react';

type GmpProps = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
  place?: string;
  orientation?: 'horizontal' | 'vertical';
  'data-google-element'?: string;
};

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'gmp-place-details': GmpProps;
      'gmp-place-details-compact': GmpProps;
      'gmp-place-details-place-request': GmpProps;
      'gmp-place-all-content': GmpProps;
      'gmp-place-standard-content': GmpProps;
      'gmp-place-content-config': GmpProps;
      'gmp-place-rating': GmpProps;
      'gmp-place-type': GmpProps;
      'gmp-place-price': GmpProps;
      'gmp-place-open-now-status': GmpProps;
    }
  }
}
