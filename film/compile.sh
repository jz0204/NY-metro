#!/bin/bash
set -eu
cd "$(dirname "$0")"
base="${F:-/tmp/metrosim-film}"
mkdir -p "$base"
"${CXX:-g++}" -fopenmp -O3 -ffast-math -march=native -std=c++20 -fPIC -shared ${CXXFLAGS:-} -Wno-deprecated-volatile -Wno-volatile -Wno-unknown-warning-option projector.cpp ${EMBREE_LIBS:--lembree4} -o "$base/projector.new.so"
mv "$base/projector.new.so" "$base/projector.so"
