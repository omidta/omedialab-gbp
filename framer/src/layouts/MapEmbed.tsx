import { embedUrl } from '../core/links.js';
import { FLOATING_SHADOW, baseStyle } from './base.js';
import type { LayoutProps } from './types.js';

/** Maps Embed API iframe: free and unlimited; only its frame can be styled (border, corners, the floating shadow). */
export function MapEmbed({ s }: LayoutProps) {
  return (
    <iframe
      src={embedUrl(s.apiKey, s.placeId)}
      title="Map with the business's Google rating and reviews"
      loading="lazy"
      referrerPolicy="no-referrer-when-downgrade"
      allowFullScreen
      data-rs-panel={s.panel}
      style={{
        ...baseStyle(s),
        display: 'block',
        height: `${s.mapHeight}px`,
        border: `1px solid ${s.borderColor}`,
        borderRadius: `${s.radius}px`,
        ...(s.panel === 'floating' ? { boxShadow: FLOATING_SHADOW } : {}),
      }}
    />
  );
}
