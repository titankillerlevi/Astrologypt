const React = window.React;
const ReactDOM = window.ReactDOM;
const h = React.createElement;

function App() {
  const [serviceStatus, setServiceStatus] = React.useState('Checking backend…');

  React.useEffect(() => {
    let active = true;

    fetch(window.astrologyApiUrl('/api/health'))
      .then(async response => {
        if (!response.ok) throw new Error('Backend is unavailable.');
        return response.json();
      })
      .then(data => {
        if (!active) return;
        setServiceStatus(data.aiConfigured ? 'Backend ready · AI configured' : 'Backend ready · configure AI on the API host');
      })
      .catch(() => {
        if (active) setServiceStatus('Backend unavailable · check the configured API URL');
      });

    return () => {
      active = false;
    };
  }, []);

  return h('main', { className: 'app-shell' },
    h('header', { className: 'app-header' },
      h('div', { className: 'app-brand' },
        h('span', { className: 'brand-mark', 'aria-hidden': 'true' }, 'ॐ'),
        h('div', null,
          h('h1', null, 'Vedic Astrology Planner'),
          h('p', null, 'React frontend · Node.js calculation and API service')
        )
      ),
      h('span', { className: 'service-status', role: 'status' }, serviceStatus),
      h('a', { href: './horary_with_ai_chatbot.html', target: '_blank', rel: 'noreferrer' }, 'Open standalone')
    ),
    h('iframe', {
      className: 'planner-frame',
      title: 'Vedic Astrology Planner',
      src: './horary_with_ai_chatbot.html'
    })
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  h(React.StrictMode, null, h(App))
);
