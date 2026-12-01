export async function syncRequest(action, method = 'GET', body) {
  const response = await fetch('/api/sync?action=' + action, {
    method, cache:'no-store', headers:body ? {'Content-Type':'application/json'} : undefined,
    body:body ? JSON.stringify(body) : undefined
  });
  if (response.status === 401) throw new Error('Google 로그인이 만료됐어요. 다시 로그인해 주세요.');
  if (response.status === 409) throw new Error('다른 기기에서 먼저 저장했어요. 최신 기록을 불러왔으니 변경을 다시 입력해 주세요.');
  if (!response.ok) throw new Error('기록을 동기화할 수 없어요. 연결을 확인해 주세요.');
  return response.json();
}
