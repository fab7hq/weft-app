// The files that went with a message of the person's, under its words.
import { useEffect, useRef } from 'preact/hooks';
import { current, link } from '../machine';
import { type FileOf, go } from '../nav';
import { pictureOf, readPicture, sentName } from '../sent';
import type { Ref, SentFile } from '../viewer/kinds';
import { fill } from '../words';
import { Icon } from './Icon';

/** Opens its file. A picture is read once it comes into sight. */
function One({ of, file }: { of: FileOf; file: Ref }) {
  const box = useRef<HTMLButtonElement>(null);
  const shown = pictureOf(file.path);
  const connected = link.value === 'connected';
  const picture = file.kind === 'image';
  const whose = JSON.stringify(of);
  useEffect(() => {
    if (!picture || !connected || !box.current) return;
    const seen = new IntersectionObserver((all) => {
      if (!all.some((x) => x.isIntersecting)) return;
      seen.disconnect();
      void readPicture(of, file.path);
    });
    seen.observe(box.current);
    return () => seen.disconnect();
  }, [whose, file.path, picture, connected]);
  const open = () => {
    const machine = current.value;
    if (machine) go({ name: 'file', machine: machine.id, of, ref: file });
  };
  return (
    <button ref={box} type="button" class="msg-file" title={file.path} onClick={open}>
      {shown ? <img src={shown} alt="" /> : <Icon name="file" />}
      <span>{sentName(file.path)}</span>
    </button>
  );
}

export const SentFiles = ({ of, files }: { of: FileOf; files: SentFile[] }) => (
  <div class="sent-files">
    {files.map((f, n) =>
      f.now ? <One key={n} of={of} file={f.now} /> : (
        <span key={n} class="msg-file msg-file--gone" title={f.path}>
          <Icon name="file" />
          <span>{fill('file.not_kept', { name: sentName(f.path) })}</span>
        </span>
      ),
    )}
  </div>
);
