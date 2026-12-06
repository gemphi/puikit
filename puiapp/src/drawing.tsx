import React from 'react';
import { Box } from '@pui/components';
import { assetUrl } from './data';

const svgs = new Map<string, Promise<string>>();

/** A drawing of the media store, inline so its lines take the ink of what holds it (`currentColor`), as wide as asked
 *  and as high as it is drawn. */
export const Drawing: React.FC<{ src: string; width: string }> = ({ src, width }) => {
  const [svg, setSvg] = React.useState('');
  React.useEffect(() => {
    const url = assetUrl(src);
    if (!svgs.has(url)) svgs.set(url, fetch(url).then((r) => (r.ok ? r.text() : '')));
    void (svgs.get(url) as Promise<string>).then((text) => setSvg(text.replace(/ width="[\d.]+" height="[\d.]+"/, ' width="100%" height="100%"')));
  }, [src]);
  return <Box as="span" aria-hidden style={{ display: 'block', width, flex: 'none' }} dangerouslySetInnerHTML={{ __html: svg }} />;
};

/** The robot of an app (its data names each picture), as a page that is empty or waiting shows it. */
export const Robot: React.FC<{ src?: string; size?: string }> = ({ src, size = '6rem' }) => (src ? <Drawing src={src} width={size} /> : null);
