import type { DetailedHTMLProps, HTMLAttributes, Ref } from 'react';

type SakugaProps = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
  ref?: Ref<any>;
  class?: string;
  variant?: string;
  disabled?: boolean;
  label?: string;
  duration?: number;
  text?: string;
  placeholder?: string;
  value?: string | number;
};

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'sakuga-button': SakugaProps;
      'sakuga-progress': SakugaProps;
      'sakuga-input': SakugaProps;
      'sakuga-tabs': SakugaProps;
      'sakuga-toast': SakugaProps;
      'sakuga-tooltip': SakugaProps;
    }
  }
}
