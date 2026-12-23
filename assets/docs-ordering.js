jQuery(function ($) {
    var list = document.getElementById('the-list');
    if (!list || typeof SoamesDocsOrder === 'undefined') return;

    var config = SoamesDocsOrder;
    var $list = $(list);
    var $status = $('<p role="status" aria-live="polite"></p>');
    $list.closest('table').before($status);
    var busy = false;
    var drag = null;

    function rows() {
        return Array.from(list.querySelectorAll(':scope > tr.iedit[id^="post-"]'));
    }

    function parent(row) {
        return row.querySelector('.soames-order').dataset.parent;
    }

    function siblings(row) {
        return rows().filter(function (other) { return parent(other) === parent(row); });
    }

    function number(group) {
        group.forEach(function (row, index) {
            row.querySelector('.soames-position').textContent = index;
        });
    }

    function complete() {
        return !config.filtered && rows().length === Number(config.total) &&
            !$list.find('.inline-edit-row:visible').length;
    }

    function enable() {
        $list.find('.soames-grip').remove();
        if (!complete()) {
            $status.text('To reorder, clear filters and sorting, then use Screen Options to show all articles on one page.');
            return;
        }
        $status.text('Drag an article within its group, or focus its grip and use the up and down arrow keys.');
        var counts = new Map();
        rows().forEach(function (row) {
            counts.set(parent(row), (counts.get(parent(row)) || 0) + 1);
        });
        rows().forEach(function (row) {
            if (counts.get(parent(row)) < 2) return;
            var title = $(row).find('.row-title').text();
            $('<span class="soames-grip dashicons dashicons-move" tabindex="0" role="group" aria-roledescription="reorder handle" aria-keyshortcuts="ArrowUp ArrowDown"></span>')
                .attr('aria-label', 'Move ' + title + ' with the up and down arrow keys')
                .attr('title', 'Drag or use the up and down arrow keys')
                .prependTo(row.querySelector('.soames-order'));
        });
    }

    // WordPress renders a depth-first tree. Move the whole branch, even when
    // sortable places its placeholder between another parent and its children.
    function snapshot(row) {
        var all = rows();
        var group = siblings(row);
        var branch = [row];
        for (var i = all.indexOf(row) + 1; i < all.length; i++) {
            if (!branch.some(function (item) { return item.id === 'post-' + parent(all[i]); })) break;
            branch.push(all[i]);
        }
        return {
            row: row, all: all, group: group, branch: branch,
            numbers: group.map(function (el) { return el.querySelector('.soames-position').textContent; })
        };
    }

    function restore(move) {
        move.all.forEach(function (row) { list.appendChild(row); });
        move.group.forEach(function (row, i) {
            row.querySelector('.soames-position').textContent = move.numbers[i];
        });
    }

    function save(move, group) {
        restore(move);
        var old = move.group.indexOf(move.row);
        var target = group.indexOf(move.row);
        if (target === old) return;

        var anchor = move.group[target];
        var before = target < old ? anchor : snapshot(anchor).branch.slice(-1)[0].nextSibling;
        move.branch.forEach(function (row) { list.insertBefore(row, before); });
        number(group);
        busy = true;
        $list.attr('aria-busy', 'true').sortable('disable');
        $status.text('Saving order…');

        function failed() {
            // A lost response may follow a committed write. Require a fresh
            // server view before another save, even after restoring the UI.
            restore(move);
            $list.attr('aria-busy', 'false').find('.soames-grip').remove();
            $status.attr('role', 'alert').text('Could not confirm the order. ')
                .append($('<a>Reload to see the saved order.</a>').attr('href', location.href));
        }

        $.ajax({
            type: 'POST', url: config.ajaxUrl, dataType: 'json', timeout: 20000,
            data: {
                action: 'soames_reorder_docs', nonce: config.nonce,
                parent: parent(move.row),
                order: group.map(function (row) { return row.id.slice(5); })
            }
        }).done(function (result) {
            if (!result || !result.success) return failed();
            // WordPress reads Quick Edit defaults from hidden inline data.
            group.forEach(function (row, i) { $(row).find('.hidden .menu_order').text(i); });
            busy = false;
            $list.attr('aria-busy', 'false').sortable('enable');
            $status.text('Order saved. Position ' + target + ' within this group.');
        }).fail(failed);
    }

    enable();
    if (!complete()) return;

    $list.on('keydown', '.soames-grip', function (event) {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        if (busy || drag || !complete()) return;
        var move = snapshot(this.closest('tr'));
        var group = move.group.slice();
        var from = group.indexOf(move.row);
        var to = from + (event.key === 'ArrowUp' ? -1 : 1);
        if (to < 0 || to >= group.length) return;
        group.splice(from, 1);
        group.splice(to, 0, move.row);
        save(move, group);
        this.focus();
    });

    // Quick Edit replaces the row, including the Order cell.
    $(document).on('ajaxComplete', function (event, xhr, settings) {
        if (!busy && typeof settings.data === 'string' && /(^|&)action=inline-save(&|$)/.test(settings.data)) enable();
    });

    $list.sortable({
        items: function (event) {
            var row = event && $(event.target).closest('tr.iedit')[0];
            if (!row) return $(rows());
            return complete() && row.querySelector('.soames-grip') ? $(siblings(row)) : $();
        },
        cancel: 'a, button, input, select, textarea, label, .row-actions, .toggle-row',
        axis: 'y',
        cursor: 'grabbing',
        tolerance: 'pointer',
        placeholder: 'soames-docs-order-placeholder',
        helper: function (event, row) {
            row.children().each(function () { $(this).width($(this).width()); });
            return row;
        },
        start: function (event, ui) {
            drag = snapshot(ui.item[0]);
            ui.placeholder.height(ui.item.height());
            $(drag.branch.slice(1)).hide();
            $list.sortable('refreshPositions');
            $(document).on('keydown.soamesOrder', function (e) {
                if (e.key === 'Escape') {
                    drag.cancelled = true;
                    $(document).trigger('mouseup');
                }
            });
        },
        change: function (event, ui) {
            var preview = Array.from(list.children).filter(function (el) {
                return el === ui.placeholder[0] || (el !== drag.row && drag.group.includes(el));
            }).map(function (el) { return el === ui.placeholder[0] ? drag.row : el; });
            number(preview);
        },
        stop: function (event, ui) {
            $(document).off('keydown.soamesOrder');
            ui.item.children().css('width', '');
            $(drag.branch.slice(1)).show();
            if (drag.cancelled) restore(drag);
            else save(drag, siblings(drag.row));
            drag = null;
        }
    });
});
