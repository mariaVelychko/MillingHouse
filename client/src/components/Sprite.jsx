import sprite from './sprite.svg?raw';

export default function Sprite() {
  return <div dangerouslySetInnerHTML={{ __html: sprite }} />;
}
