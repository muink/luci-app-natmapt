'use strict';
'require form';
'require dom';
'require poll';
'require rpc';
'require uci';
'require view';

const conf = 'natmap';
const natmap_instance = 'natmap';

function getInstances() {
	const callServiceList = rpc.declare({
		object: 'service',
		method: 'list',
		params: ['name'],
		expect: { '': {} }
	});

	return L.resolveDefault(callServiceList(conf), {}).then((res) => {
		try {
			return res[conf].instances || {};
		} catch (e) {}
		return {};
	});
}

function getLog(instance) {
	const callGetLog = rpc.declare({
		object: 'luci.natmap',
		method: 'get_log',
		params: ['instance'],
		expect: { '': {} }
	});

	return callGetLog(instance).then((res) => {
		if (res.result === false)
			return _('Unable to read logs: %s').format(res.error);
		return res.result;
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

		let m, s, o, ss, so;

		m = new form.Map(conf, _('NATMap') + _(' Logs'));

		s = m.section(form.TypedSection, 'global');
		s.anonymous = true;

		o = s.option(form.ListValue, '_instance');
		o.value('', _('-- Please choose --'));
		uci.sections(conf, natmap_instance).forEach((cfg) => {
			if (cfg.enable != 1)
				return;

			const section_id = cfg['.name'];
			const comment = cfg.comment || section_id;

			const instance = instances[section_id];
			const label = '%s (%s) - %s'.format(comment, section_id, instance?.pid || _('Stopped'));

			o.value(section_id, label);
		});
		o.onchange = function(ev, section_id, value) {
			this.default = value;
			const log_textarea = document.getElementById('log_textarea');
			renderLog(log_textarea, value);
		}
		o.write = function() {};
		o.remove = function() {};

		function renderLog(El, instance) {
			if (!instance)
				return dom.content(El, E('pre', { 'wrap': 'pre' }, _('Please select an instance to view logs.')));

			getLog(instance).then((log) => {
				let text = E('pre', { 'wrap': 'pre' }, [ log || _('No logs available.') ]);
				return dom.content(El, text);
			});
		}

		o = s.option(form.DummyValue, '_logview');
		o.render = function(option_index, section_id, in_table) {
			const log_textarea = E('div', { 'id': 'log_textarea' },
				E('pre', {
					'class': 'spinning'
				}, _('Collecting data...'))
			);

			poll.add(L.bind(function() {
				const instance = this.section.getOption('_instance')?.formvalue(section_id);
				renderLog(log_textarea, instance);
			}, o));

			return E([
				E('div', {'class': 'cbi-map'}, [
					E('div', {'class': 'cbi-section'}, [
						log_textarea,
						E('div', {'style': 'text-align:right'},
							E('small', {}, _('Refresh every %s seconds.').format(L.env.pollinterval))
						)
					])
				])
			]);
		};

		return m.render();
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
