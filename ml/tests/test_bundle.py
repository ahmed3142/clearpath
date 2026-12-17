import json

import pytest

from hsmodel.bundle import DATA_FILES, build_bundle, main


@pytest.fixture
def data(tmp_path):
    folder = tmp_path / "data"
    folder.mkdir()
    for name in DATA_FILES:
        (folder / name).write_text("{}\n")
    (folder / "notes-private.txt").write_text("never upload")
    return folder


def test_the_dataset_holds_only_the_prepared_files_and_the_package(data, tmp_path):
    dataset, _, _ = build_bundle(data, tmp_path / "bundle", user="someone")

    names = {path.name for path in dataset.iterdir()}
    assert names == {*DATA_FILES, "hs_metrics.py", "dataset-metadata.json"}
    metadata = json.loads((dataset / "dataset-metadata.json").read_text())
    assert metadata["id"] == "someone/clearpath-hs-training"
    assert metadata["licenses"] == [{"name": "apache-2.0"}]


def test_the_kernel_is_private_and_runs_on_a_gpu_with_the_dataset(data, tmp_path):
    _, kernel, _ = build_bundle(data, tmp_path / "bundle", user="someone")

    metadata = json.loads((kernel / "kernel-metadata.json").read_text())
    assert metadata["id"] == "someone/clearpath-hs-train"
    assert metadata["is_private"] is True
    assert metadata["enable_gpu"] is True
    assert metadata["enable_internet"] is True
    assert metadata["dataset_sources"] == ["someone/clearpath-hs-training"]
    assert (kernel / metadata["code_file"]).exists()


def test_the_export_notebook_reads_the_training_output_and_needs_no_gpu(data, tmp_path):
    _, _, export = build_bundle(data, tmp_path / "bundle", user="someone")

    metadata = json.loads((export / "kernel-metadata.json").read_text())
    assert metadata["id"] == "someone/clearpath-hs-export"
    assert metadata["is_private"] is True
    assert metadata["enable_gpu"] is False
    assert metadata["kernel_sources"] == ["someone/clearpath-hs-train"]
    assert metadata["dataset_sources"] == ["someone/clearpath-hs-training"]
    assert (export / metadata["code_file"]).exists()


def test_refuses_a_missing_data_file_or_an_odd_user_name(data, tmp_path):
    (data / "train.jsonl").unlink()
    with pytest.raises(SystemExit, match=r"train\.jsonl"):
        build_bundle(data, tmp_path / "bundle", user="someone")
    with pytest.raises(SystemExit, match="user name"):
        build_bundle(data, tmp_path / "bundle", user="../x")


def test_rebuilding_replaces_the_old_bundle(data, tmp_path):
    out = tmp_path / "bundle"
    build_bundle(data, out, user="someone")
    (out / "dataset" / "stale.txt").write_text("old")

    dataset, _, _ = build_bundle(data, out, user="someone")

    assert not (dataset / "stale.txt").exists()


def test_main_builds_from_the_command_line(data, tmp_path, capsys):
    main(["--data", str(data), "--out", str(tmp_path / "bundle"), "--user", "someone"])

    assert "someone/clearpath-hs-train" in capsys.readouterr().out
