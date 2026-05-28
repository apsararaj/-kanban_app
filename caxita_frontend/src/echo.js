import Echo from 'laravel-echo';
import Pusher from 'pusher-js';

window.Pusher = Pusher;

export const initEcho = (token, host = 'localhost', port = 8080, scheme = 'http') => {
    // Determine the API url host
    const apiHost = 'localhost:8000';

    return new Echo({
        broadcaster: 'pusher',
        key: 'rbhbereeqbksii1vnfcc',
        cluster: 'mt1',
        wsHost: host,
        wsPort: port,
        forceTLS: false,
        disableStats: true,
        enabledTransports: ['ws', 'wss'],
        authEndpoint: `${scheme}://${apiHost}/api/broadcasting/auth`,
        auth: {
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: 'application/json',
            },
        },
    });
};
