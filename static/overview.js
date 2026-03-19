const statusEl = document.getElementById('overview-status');
const kpiRecords = document.getElementById('kpi-records');
const kpiSem1 = document.getElementById('kpi-sem1');
const kpiSem2 = document.getElementById('kpi-sem2');
const kpiAttention = document.getElementById('kpi-attention');
const weakRanking = document.getElementById('weak-topic-ranking');

function setStatus(message, tone = 'info') {
  statusEl.textContent = message;
  statusEl.className = `ui-message ${tone}`;
}

function flattenWeakTopics(weakTopicsBySubject, subjects) {
  const labelMap = Object.fromEntries((subjects || []).map((item) => [item.key, item.label]));
  const rows = [];
  Object.entries(weakTopicsBySubject || {}).forEach(([subject, topics]) => {
    (topics || []).forEach((item) => {
      rows.push({
        label: `${labelMap[subject] || subject}: ${item.topic}`,
        count: item.count,
      });
    });
  });
  rows.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  return rows;
}

function renderWeakRanking(rows) {
  weakRanking.innerHTML = '';
  if (!rows.length) {
    weakRanking.innerHTML = '<li class="muted-text">No weak-topic data available yet.</li>';
    return;
  }

  rows.slice(0, 10).forEach((item) => {
    const li = document.createElement('li');
    li.innerHTML = `<span>${item.label}</span><strong>${item.count}</strong>`;
    weakRanking.appendChild(li);
  });
}

function createCharts(data) {
  const subjects = data.subjects || [];
  const labels = subjects.map((item) => item.label);
  const sem1Values = subjects.map((item) => data.average_sem1_by_subject?.[item.key] || 0);
  const sem2Values = subjects.map((item) => data.average_pred_sem2_by_subject?.[item.key] || 0);

  const commonOptions = {
    responsive: true,
    maintainAspectRatio: true,
    aspectRatio: 2.2,
    plugins: {
      legend: { labels: { boxWidth: 14, usePointStyle: true } },
    },
  };

  new Chart(document.getElementById('overall-prediction-chart'), {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Sem 1 (Actual Average)',
          data: sem1Values,
          backgroundColor: '#3d91ee',
          borderRadius: 8,
        },
        {
          label: 'Sem 2 (Projected Average)',
          data: sem2Values,
          backgroundColor: '#ff9b61',
          borderRadius: 8,
        },
      ],
    },
    options: {
      ...commonOptions,
      aspectRatio: 2.1,
      scales: {
        y: { beginAtZero: true, max: 100, ticks: { stepSize: 10 } },
      },
    },
  });

  new Chart(document.getElementById('direction-chart'), {
    type: 'doughnut',
    data: {
      labels: ['Improving / Stable', 'Needs Attention'],
      datasets: [
        {
          data: [data.direction_counts?.improving || 0, data.direction_counts?.needs_attention || 0],
          backgroundColor: ['#1ea56f', '#f05d5e'],
          borderWidth: 0,
        },
      ],
    },
    options: {
      ...commonOptions,
      aspectRatio: 1.8,
      cutout: '62%',
    },
  });

  const weakRows = flattenWeakTopics(data.weak_topics_by_subject, subjects).slice(0, 12);
  new Chart(document.getElementById('overall-weak-topics-chart'), {
    type: 'bar',
    data: {
      labels: weakRows.map((item) => item.label),
      datasets: [
        {
          label: 'Weak Topic Count',
          data: weakRows.map((item) => item.count),
          backgroundColor: '#5d7ffc',
          borderRadius: 8,
        },
      ],
    },
    options: {
      ...commonOptions,
      aspectRatio: 2.3,
      indexAxis: 'y',
      plugins: { legend: { display: false } },
      scales: { x: { beginAtZero: true, ticks: { precision: 0 } } },
    },
  });

  renderWeakRanking(weakRows);
}

async function loadOverview() {
  setStatus('Loading analytics...', 'info');

  const response = await fetch('/api/analytics/overall');
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    setStatus(data.error || 'Could not load overview analytics.', 'error');
    return;
  }

  const subjects = data.subjects || [];
  const sem1Overall = subjects.length
    ? subjects.reduce((sum, item) => sum + (data.average_sem1_by_subject?.[item.key] || 0), 0) / subjects.length
    : 0;
  const sem2Overall = subjects.length
    ? subjects.reduce((sum, item) => sum + (data.average_pred_sem2_by_subject?.[item.key] || 0), 0) / subjects.length
    : 0;

  kpiRecords.textContent = data.total_records ?? 0;
  kpiSem1.textContent = `${sem1Overall.toFixed(1)}%`;
  kpiSem2.textContent = `${sem2Overall.toFixed(1)}%`;
  kpiAttention.textContent = data.direction_counts?.needs_attention ?? 0;

  createCharts(data);

  if ((data.total_records || 0) === 0) {
    setStatus('No records yet. Add students and semester entries to see analytics.', 'info');
    return;
  }

  setStatus('Overview updated from latest records.', 'success');
}

loadOverview();
