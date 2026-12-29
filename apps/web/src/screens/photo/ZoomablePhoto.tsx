import { type MouseEvent, useRef, useState } from 'react';
import {
  type ReactZoomPanPinchContentRef,
  TransformComponent,
  TransformWrapper,
} from 'react-zoom-pan-pinch';

import { usePhotoFile } from '@/components/use-photo-file';
import type { Cover } from '@/herd/animal-view';

interface ZoomablePhotoProps {
  readonly photo: Cover;
  readonly alt: string;
}

/** The whole photo in the space it is given. Two fingers or two taps zoom, and one finger moves. */
export function ZoomablePhoto({ photo: { photoId, small }, alt }: ZoomablePhotoProps) {
  const file = usePhotoFile(photoId);
  const [ratio, setRatio] = useState<number | null>(null);
  const zoom = useRef<ReactZoomPanPinchContentRef>(null);
  const onClick = useDoubleTap(({ clientX, clientY }) => {
    if (!zoom.current) return;
    const { instance, resetTransform, zoomToPoint } = zoom.current;
    void (instance.state.scale > 1 ? resetTransform() : zoomToPoint(2.5, clientX, clientY));
  });
  return (
    <TransformWrapper
      ref={zoom}
      centerOnInit
      centerZoomedOut
      maxScale={5}
      doubleClick={{ disabled: true }}
      keyboard={{ disabled: false }}
    >
      <TransformComponent
        wrapperProps={{ role: 'group', 'aria-label': alt, onClick }}
        wrapperClass="outline-ring -outline-offset-3 focus-visible:outline-3"
        // In `style`, because the library's own styles win over the classes.
        wrapperStyle={{
          width: '100%',
          height: '100%',
          containerType: 'size',
          touchAction: 'none',
        }}
      >
        <img
          src={file ?? small}
          alt={alt}
          onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => {
            setRatio(naturalWidth / naturalHeight);
          }}
          className="max-w-none"
          // As large as fits. No empty border around it, or the photo could be moved out of sight.
          style={{
            width: ratio === null ? 0 : `min(100cqw, ${String(ratio * 100)}cqh)`,
            aspectRatio: ratio ?? undefined,
          }}
        />
      </TransformComponent>
    </TransformWrapper>
  );
}

const DOUBLE_TAP_MS = 400;
const SAME_PLACE_PX = 40;

/**
 * The library has its own, but on a phone the mouse events that follow a tap stop its zoom, and
 * two slow taps do nothing. A click comes after all of them.
 */
function useDoubleTap(onDoubleTap: (event: MouseEvent) => void) {
  const first = useRef<{ readonly at: number; readonly x: number; readonly y: number }>(null);
  return (event: MouseEvent) => {
    const { timeStamp: at, clientX: x, clientY: y } = event;
    const last = first.current;
    const isSecond =
      last !== null &&
      at - last.at < DOUBLE_TAP_MS &&
      Math.hypot(x - last.x, y - last.y) < SAME_PLACE_PX;
    first.current = isSecond ? null : { at, x, y };
    if (isSecond) onDoubleTap(event);
  };
}
