# Performance measurements

## Local comparison

The frontend production build originally shipped one JavaScript file of 947.77 kB (264.44 kB gzip). The split build has a 380.18 kB entry file (120.72 kB gzip). Page and chart chunks load separately on demand. These figures describe the entry file, and additional chunks are downloaded when needed.

The backend comparison used the same temporary SQLite database with 20 departments, 100 faculty and 200 students. Each endpoint was called eight times through FastAPI's test client. Times are medians and include request handling and serialization. SQL statements were counted using SQLAlchemy's cursor event.

| Endpoint | Before median | After median | Before SQL | After SQL |
| --- | ---: | ---: | ---: | ---: |
| Admin dashboard | 63.5 ms | 11.8 ms | 115 | 20 |
| Faculty list | 56.6 ms | 11.1 ms | 102 | 2 |
| Student list | 188.6 ms | 13.0 ms | 402 | 3 |

These local measurements exclude network latency and do not establish Neon response times. Browser navigation timing could not be measured reliably in the local automation environment. Measure it on the target laptop with browser DevTools before deployment.

## Behavior

Workspace pages load on demand inside their existing layouts. Hovering or focusing a navigation link starts loading its page. Read-mostly API collections are reused for 30 seconds and dashboard summaries for 10 seconds. Successful writes and sign-out clear the cache. Live lecture details and authentication checks always request fresh data.

Dashboard counts use grouped queries. Staff and student lists load related records in batches. The database schema is unchanged.

## Verification

Run `npm run build` in frontend and `python -m pytest -q` in backend. For production measurements, use the Network and Performance panels with the actual deployment and a representative authorized account.
