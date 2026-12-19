'use strict';
'require rpc';
'require uci';
'require view';

const conf = 'natmap';
const natmap_instance = 'natmap';

const callGetLog = rpc.declare({
	object: 'luci.natmap',
	method: 'get_log',
	params: ['sid'],
	expect: { log: '', stopped: false, error: '' }
});

const callServiceList = rpc.declare({
	object: 'service',
	method: 'list',
	params: ['name'],
	expect: { '': {} }
});

function getInstances() {
	return L.resolveDefault(callServiceList(conf), {}).then((res) => {
		try {
			return res[conf].instances || {};
		} catch (e) {}
		return {};
	});
}

function getLog(section) {
	return callGetLog(section).then((res) => {
		if (res.error)
			return _('Unable to read logs: %s').format(res.error);
		if (res.stopped)
			return _('No logs available for this stopped instance.');
		return res.log || _('No log entries');
	}).catch((e) => {
		return _('Unable to read logs: %s').format(e.message);
	});
}

return view.extend({
	load() {
		return Promise.all([
			uci.load(conf),
			getInstances()
		]);
	},

	render(res) {
		let instances = res[1];
		const sections = uci.sections(conf, natmap_instance);
		const select = E('select', { 'class': 'cbi-input-select' });
		const output = E('pre', {
			'style': 'white-space:pre-wrap;overflow:auto;max-height:70vh;'
		}, _('Select an instance to view its logs.'));
		const refresh = E('button', {
			'class': 'btn cbi-button cbi-button-action',
			'click': function() {
				updateLog();
			}
		}, _('Refresh'));

		function updateLog() {
			const section = select.value;
			if (!section) {
				output.textContent = _('No NATMap instances configured');
				return;
			}

			output.textContent = _('Loading...');
			getInstances().then((current) => {
				instances = current;
				getLog(section).then((log) => {
					output.textContent = log;
				});
			});
		}

		sections.forEach((section) => {
			const sid = section['.name'];
			const comment = section.comment || sid;
			const instance = instances[sid];
			const label = instance && instance.pid ?
				'%s (%s)'.format(comment, sid) : '%s (%s) - %s'.format(comment, sid, _('Stopped'));

			select.appendChild(E('option', { 'value': sid }, label));
		});

		select.addEventListener('change', updateLog);

		const wrap = E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, _('NATMap Logs')),
			E('div', { 'class': 'cbi-section' }, [
				E('div', { 'class': 'cbi-section-node' }, [
					E('label', { 'class': 'cbi-value-title' }, _('Instance')),
					E('div', { 'class': 'cbi-value-field' }, [select, ' ', refresh])
				]),
				E('div', { 'class': 'cbi-section-node' }, [output])
			])
		]);

		if (sections.length) {
			select.selectedIndex = 0;
			updateLog();
		}

		return wrap;
	}
});
