import { links } from "../_lib/links";
import { Reveal } from "./reveal";

/** The command is the one from the SFTP docs, with their example user name. */
export function YourFiles() {
  return (
    <section className="section" id="files" data-section="violet" aria-labelledby="files-title">
      <div className="shell files">
        <div>
          <Reveal id="files-title">Your files are one command away.</Reveal>
          <p className="lead muted">Copy your app’s data or your whole Minecraft world to your own computer whenever you like. FileZilla and WinSCP work too.</p>
          <p><a className="link" href={links.docsSftp}>How to connect over SFTP</a></p>
        </div>
        <div className="code">
          <pre tabIndex={0}>
            <code>
              <span><i data-tint={1}>$</i> sftp -P 2022 <i data-tint={3}>alex.1a2b3c4d@fsn1.ocd.vaultscope.de</i>{"\n"}</span>
              <span><i data-tint={1}>sftp&gt;</i> get -r <i data-tint={2}>world</i>{"\n"}</span>
            </code>
          </pre>
        </div>
      </div>
    </section>
  );
}
