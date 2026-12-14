// LOCAL ONLY. Inside the dev container, 127.0.0.1:<port> is the container itself, but the browser
// needs the same Supabase URL (http://127.0.0.1:55321). This forwards it to the host's Supabase.
import process from 'node:process';
import net from 'node:net';

const [, , port = '55321'] = process.argv;
net
  .createServer((client) => {
    const upstream = net.connect(Number(port), 'host.docker.internal');
    client.pipe(upstream).pipe(client);
    const close = () => {
      client.destroy();
      upstream.destroy();
    };
    client.on('error', close);
    upstream.on('error', close);
  })
  .listen(Number(port), '127.0.0.1');
