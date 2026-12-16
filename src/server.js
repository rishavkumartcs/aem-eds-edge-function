const SUBMISSION_PREFIX = 'form-submissions/';

const ALLOWED_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:3001',
  'https://your-eds-domain.aem.live',
];

function getCorsHeaders(request) {
  const origin = request.headers.get('Origin');

  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };

  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }

  return headers;
}

function jsonResponse(request, body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: getCorsHeaders(request),
  });
}

async function handleForm(request, store) {
  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json') {
    return jsonResponse(request, { success: false, message: 'Content-Type must be application/json' }, 415);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(request, { success: false, message: 'Invalid JSON' }, 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body) || !('data' in body)) {
    return jsonResponse(request, { success: false, message: 'data is required' }, 400);
  }

  let destination;
  try {
    destination = new URL(body.endpoint);
    if (destination.protocol !== 'https:' || destination.username || destination.password) {
      throw new Error('Invalid destination');
    }
  } catch {
    console.error('FORM_ENDPOINT must be a configured HTTPS URL without credentials');
    return jsonResponse(request, { success: false, message: 'Form destination is not configured' }, 500);
  }
  if (body.endpoint !== undefined && body.endpoint !== destination.href) {
    return jsonResponse(request, { success: false, message: 'Endpoint does not match configured destination' }, 400);
  }

  const submission = {
    timestamp: new Date().toISOString(),
    endpoint: destination.href,
    data: body.data,
  };
  await store.put(`${SUBMISSION_PREFIX}${crypto.randomUUID()}`, JSON.stringify(submission));

  let upstream;
  try {
    upstream = await fetch(destination.href, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body.data),
      redirect: 'manual',
    });
  } catch (error) {
    console.error('Form forwarding failed:', error);
    return jsonResponse(request, { success: false, message: 'Submission saved but forwarding failed' }, 502);
  }
  if (!upstream.ok) {
    console.error(`Form destination returned status ${upstream.status}`);
    return jsonResponse(request, { success: false, message: 'Submission saved but forwarding failed' }, 502);
  }

  let responseData;
  try {
    responseData = await upstream.json();
  } catch (error) {
    console.error('Form destination returned invalid JSON:', error);
    return jsonResponse(request, { success: false, message: 'Submission saved but destination returned invalid JSON' }, 502);
  }
  return jsonResponse(request, { success: true, message: 'Thank you for your submission', response: responseData });
}

// async function handleSubmissions(request, store, getToken) {
//   const authorization = request.headers.get('authorization');
//   if (!authorization || !authorization.startsWith('Bearer ')) {
//     return jsonResponse(request, { success: false, message: 'Unauthorized' }, 401);
//   }

//   const token = await getToken();
//   if (!token) {
//     throw new Error('FORM_READ_TOKEN is empty');
//   }
//   const encoder = new TextEncoder();
//   const [actual, expected] = await Promise.all([
//     crypto.subtle.digest('SHA-256', encoder.encode(authorization.slice(7))),
//     crypto.subtle.digest('SHA-256', encoder.encode(token)),
//   ]);
//   const actualBytes = new Uint8Array(actual);
//   const expectedBytes = new Uint8Array(expected);
//   let difference = 0;
//   for (let i = 0; i < actualBytes.length; i += 1) {
//     difference |= actualBytes[i] ^ expectedBytes[i];
//   }
//   if (difference !== 0) {
//     return jsonResponse(request, { success: false, message: 'Unauthorized' }, 401);
//   }

//   const cursor = new URL(request.url).searchParams.get('cursor') || undefined;
//   const page = await store.list({ prefix: SUBMISSION_PREFIX, limit: 100, cursor });
//   const submissions = await Promise.all(page.list.map(async (key) => {
//     const entry = await store.get(key);
//     if (!entry) {
//       throw new Error('Listed submission is unavailable');
//     }
//     return entry.json();
//   }));
//   return jsonResponse(request, {
//     success: true,
//     count: submissions.length,
//     submissions,
//     cursor: page.cursor ?? null,
//   });
// }

async function handleSubmissions(request, store, getToken) {

  const cursor =
    new URL(request.url).searchParams.get('cursor') || undefined;

  const page = await store.list({
    prefix: SUBMISSION_PREFIX,
    limit: 100,
    cursor,
  });

  const submissions = await Promise.all(
    page.list.map(async (key) => {
      const entry = await store.get(key);

      if (!entry) {
        throw new Error('Listed submission is unavailable');
      }

      return entry.json();
    })
  );

  return jsonResponse(request, {
    success: true,
    count: submissions.length,
    submissions,
    cursor: page.cursor ?? null,
  });
}


export { handleForm, handleSubmissions, getCorsHeaders };
