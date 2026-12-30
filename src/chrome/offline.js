'use strict';

const params = new URLSearchParams(location.search);
const target = params.get('url') || '';
const reason = params.get('reason');

if (reason) document.getElementById('reason').textContent = `Check your internet connection (${reason}).`;

document.getElementById('retry').addEventListener('click', () => {
  location.replace(target.startsWith('https://') ? target : 'https://cinejoy.pk/');
});
